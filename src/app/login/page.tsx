import { LoginView } from "@/components/auth/LoginView";
import { isSupabaseConfigured } from "@/lib/supabase/config";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams;
  return (
    <LoginView
      isConfigured={isSupabaseConfigured()}
      nextPath={next && next.startsWith("/") ? next : "/"}
    />
  );
}
