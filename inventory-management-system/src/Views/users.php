<?php
use Inventory\Core\Auth;
use function Inventory\csrf_field;
use function Inventory\e;
?>
<section class="page-heading">
  <div><p class="eyebrow">ACCESS & TEAM</p><h1>User management</h1><p class="page-subtitle">Create accounts and assign least-privilege roles.</p></div>
</section>
<div class="content-columns">
  <section class="panel form-panel compact-panel">
    <div class="panel-heading"><div><h2>Add a team member</h2><p>Passwords must be at least 12 characters.</p></div></div>
    <form method="post" class="stack-form">
      <?= csrf_field() ?><input type="hidden" name="action" value="user-create"><input type="hidden" name="return_page" value="users">
      <label class="form-label" for="user-name">Full name</label><input class="form-control" id="user-name" name="name" maxlength="120" required>
      <label class="form-label mt-3" for="user-email">Email address</label><input class="form-control" id="user-email" name="email" type="email" maxlength="190" required>
      <label class="form-label mt-3" for="user-password">Temporary password</label><input class="form-control" id="user-password" name="password" type="password" minlength="12" maxlength="200" autocomplete="new-password" required>
      <label class="form-label mt-3" for="user-role">Role</label><select class="form-select" id="user-role" name="role"><option value="clerk">Clerk — sales and product view</option><option value="manager">Manager — inventory and reports</option><option value="admin">Administrator — full access</option></select>
      <button class="btn btn-primary mt-4" type="submit">Create account</button>
    </form>
  </section>
  <section class="panel table-panel">
    <div class="panel-heading"><div><h2>Team accounts</h2><p>Deactivated accounts cannot sign in.</p></div></div>
    <div class="table-responsive"><table class="table align-middle data-table"><thead><tr><th>User</th><th>Role</th><th>Status</th><th class="text-end">Access</th></tr></thead><tbody>
      <?php foreach ($users as $account): ?><tr>
        <td><b><?= e($account['name']) ?></b><small><?= e($account['email']) ?><?= (int)$account['id'] === (int)Auth::user()['id'] ? ' · You' : '' ?></small></td>
        <td><form id="role-form-<?= (int)$account['id'] ?>" method="post"><?= csrf_field() ?><input type="hidden" name="action" value="user-update"><input type="hidden" name="return_page" value="users"><input type="hidden" name="id" value="<?= (int)$account['id'] ?>"><select class="form-select form-select-sm role-select" name="role" aria-label="Role for <?= e($account['name']) ?>"><?php foreach (['admin' => 'Admin', 'manager' => 'Manager', 'clerk' => 'Clerk'] as $key => $label): ?><option value="<?= e($key) ?>" <?= $account['role'] === $key ? 'selected' : '' ?>><?= e($label) ?></option><?php endforeach; ?></select><input class="form-control form-control-sm mt-1" name="new_password" type="password" minlength="12" maxlength="200" placeholder="Optional reset (12+ chars)" autocomplete="new-password"></form></td>
        <td><span class="stock-badge <?= $account['is_active'] ? 'healthy' : 'archived' ?>"><?= $account['is_active'] ? 'Active' : 'Inactive' ?></span></td>
        <td class="text-end"><button class="btn btn-sm btn-outline-secondary" type="submit" form="role-form-<?= (int)$account['id'] ?>">Save</button>
          <?php if ((int)$account['id'] !== (int)Auth::user()['id']): ?><form method="post" class="inline-form" data-confirm="<?= $account['is_active'] ? 'Deactivate this account?' : 'Activate this account?' ?>"><?= csrf_field() ?><input type="hidden" name="action" value="user-toggle"><input type="hidden" name="return_page" value="users"><input type="hidden" name="id" value="<?= (int)$account['id'] ?>"><input type="hidden" name="active" value="<?= $account['is_active'] ? '0' : '1' ?>"><button class="btn btn-sm <?= $account['is_active'] ? 'btn-outline-danger' : 'btn-outline-success' ?>" type="submit"><?= $account['is_active'] ? 'Deactivate' : 'Activate' ?></button></form><?php endif; ?>
        </td>
      </tr><?php endforeach; ?>
    </tbody></table></div>
  </section>
</div>
