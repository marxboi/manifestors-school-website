import AdminLoginForm from "@/components/auth/admin-login-form";
import "../../admin/login/login.css";

export default function PortalLoginPage() {
  return (
    <main className="admin-login-page">
      <AdminLoginForm audience="parent" />
    </main>
  );
}
