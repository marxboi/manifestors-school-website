import AdminLoginForm from "@/components/auth/admin-login-form";
// @ts-expect-error Next.js handles CSS imports at runtime.
import "./login.css";

export default function AdminLoginPage() {
  return (
    <main className="admin-login-page">
      <AdminLoginForm />
    </main>
  );
}
