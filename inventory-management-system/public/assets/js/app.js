(() => {
  const sidebar = document.getElementById("sidebar");
  const closeSidebar = () => document.body.classList.remove("sidebar-open");

  document.querySelectorAll("[data-sidebar-toggle]").forEach((button) => {
    button.addEventListener("click", () => document.body.classList.toggle("sidebar-open"));
  });
  document.querySelectorAll("[data-sidebar-close]").forEach((element) => {
    element.addEventListener("click", closeSidebar);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSidebar();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      const search = document.querySelector(".global-search input[name=q]");
      if (search) {
        event.preventDefault();
        search.focus();
      }
    }
  });

  document.querySelectorAll("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      if (!window.confirm(form.dataset.confirm || "Are you sure?")) event.preventDefault();
    });
  });

  const lineContainer = document.getElementById("sale-lines");
  const addLineButton = document.getElementById("add-sale-line");
  if (!lineContainer || !addLineButton) return;

  const updateTotals = () => {
    let totalCents = 0;
    let lineCount = 0;
    lineContainer.querySelectorAll("[data-sale-line]").forEach((line) => {
      const select = line.querySelector(".sale-product");
      const quantity = line.querySelector(".sale-quantity");
      const option = select.selectedOptions[0];
      const cents = Math.round(Number(option?.dataset.price || 0) * 100);
      const available = Number(option?.dataset.available || 0);
      quantity.max = available || "";
      const count = Math.max(0, Number.parseInt(quantity.value, 10) || 0);
      const subtotal = cents * count;
      totalCents += subtotal;
      if (select.value && count > 0) lineCount += count;
      line.querySelector("[data-subtotal]").textContent =
        `$${(subtotal / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    });
    document.getElementById("sale-item-count").textContent = String(lineCount);
    document.getElementById("sale-grand-total").textContent =
      `$${(totalCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const bindLine = (line) => {
    line.querySelector(".sale-product").addEventListener("change", updateTotals);
    line.querySelector(".sale-quantity").addEventListener("input", updateTotals);
    line.querySelector(".remove-sale-line").addEventListener("click", () => {
      const lines = lineContainer.querySelectorAll("[data-sale-line]");
      if (lines.length > 1) line.remove();
      else {
        line.querySelector(".sale-product").value = "";
        line.querySelector(".sale-quantity").value = "1";
      }
      updateTotals();
    });
  };

  const template = lineContainer.querySelector("[data-sale-line]");
  bindLine(template);
  addLineButton.addEventListener("click", () => {
    const index = lineContainer.querySelectorAll("[data-sale-line]").length;
    const clone = template.cloneNode(true);
    clone.querySelector(".sale-product").name = `items[${index}][product_id]`;
    clone.querySelector(".sale-quantity").name = `items[${index}][quantity]`;
    clone.querySelector(".sale-product").value = "";
    clone.querySelector(".sale-quantity").value = "1";
    lineContainer.appendChild(clone);
    bindLine(clone);
    updateTotals();
  });
  updateTotals();
})();
