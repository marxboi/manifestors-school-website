import AdminLoginForm from "@/components/auth/admin-login-form";
// @ts-expect-error TypeScript has no declaration for this stylesheet import.
import "./login.css";

export default function AdminLoginPage() {
  return (
    <main className="admin-login-page">
      <AdminLoginForm />
    </main>
  );
}
