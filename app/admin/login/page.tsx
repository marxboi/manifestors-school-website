import AdminLoginForm from "@/components/auth/admin-login-form";
// @ts-expect-error CSS imports are handled by the framework bundler.
import "./login.css";

export default function AdminLoginPage() {
  return (
    <main className="admin-login-page">
      <AdminLoginForm />
    </main>
  );
}
