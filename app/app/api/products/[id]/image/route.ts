import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { positiveInteger } from "@/lib/validation";

const dataDirectory = process.env.APP_DATA_DIR || path.join(process.cwd(), "storage");
const imageDirectory = path.join(dataDirectory, "product-images");
const maximumImageSize = 2 * 1024 * 1024;
const mimeToExtension: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function isImage(bytes: Buffer, mime: string) {
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return mime === "image/webp" && bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
}

function localImagePath(filename: string | null) {
  if (!filename || path.basename(filename) !== filename || !/^[A-Za-z0-9._-]{1,180}$/.test(filename)) return null;
  return path.join(imageDirectory, filename);
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const { id } = await params;
  const productId = positiveInteger(id);
  if (!productId) return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  const product = db.prepare("SELECT image_path FROM products WHERE id=? AND is_active=1").get(productId) as
    { image_path: string | null } | undefined;
  const filePath = localImagePath(product?.image_path ?? null);
  if (!filePath) return NextResponse.json({ error: "Product image not found." }, { status: 404 });
  try {
    const bytes = await readFile(filePath);
    const extension = path.extname(filePath).toLowerCase();
    const mime = extension === ".png" ? "image/png" : extension === ".webp" ? "image/webp" : "image/jpeg";
    return new NextResponse(bytes, {
      headers: { "Content-Type": mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
    });
  } catch (error: unknown) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return NextResponse.json({ error: "Product image file is missing." }, { status: 404 });
    }
    throw error;
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const productId = positiveInteger(id);
  if (!productId) return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  const product = db.prepare("SELECT image_path FROM products WHERE id=? AND is_active=1").get(productId) as
    { image_path: string | null } | undefined;
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Upload must use multipart form data." }, { status: 400 });
  }
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0 || file.size > maximumImageSize ||
      !mimeToExtension[file.type]) {
    return NextResponse.json({ error: "Choose a JPG, PNG or WebP image up to 2 MB." }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isImage(bytes, file.type)) {
    return NextResponse.json({ error: "The uploaded file content is not a valid image." }, { status: 400 });
  }
  await mkdir(imageDirectory, { recursive: true });
  const filename = `${productId}-${randomUUID()}${mimeToExtension[file.type]}`;
  const filePath = localImagePath(filename);
  if (!filePath) throw new Error("Generated image filename was invalid.");
  await writeFile(filePath, bytes, { flag: "wx" });
  db.prepare("UPDATE products SET image_path=? WHERE id=?").run(filename, productId);
  const previous = localImagePath(product.image_path);
  if (previous && previous !== filePath) {
    try {
      await unlink(previous);
    } catch (error: unknown) {
      if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
    }
  }
  return NextResponse.json({ imagePath: filename });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request, true);
  if (denied) return denied;
  const { id } = await params;
  const productId = positiveInteger(id);
  if (!productId) return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  const product = db.prepare("SELECT image_path FROM products WHERE id=? AND is_active=1").get(productId) as
    { image_path: string | null } | undefined;
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  const filePath = localImagePath(product.image_path);
  if (filePath) {
    try {
      await unlink(filePath);
    } catch (error: unknown) {
      if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
    }
  }
  db.prepare("UPDATE products SET image_path=NULL WHERE id=?").run(productId);
  return NextResponse.json({ success: true });
}
