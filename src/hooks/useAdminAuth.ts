import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Real admin auth: signs in against Supabase Auth, then checks the
 * `user_roles` table (via the has_role RPC) to confirm the signed-in
 * user actually holds the 'admin' role. Being logged in is not enough
 * on its own — a student account with no role row is correctly denied.
 *
 * To create your first admin: sign a user up once (Supabase dashboard →
 * Authentication → Add user, or a one-time signup form), then insert a
 * row into user_roles: { user_id: '<that user's id>', role: 'admin' }.
 */
export function useAdminAuth() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [checking, setChecking] = useState(true);

  const checkRole = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setIsAdmin(false);
      setChecking(false);
      return;
    }
    const { data, error } = await supabase.rpc('has_role', {
      _user_id: session.user.id,
      _role: 'admin',
    });
    setIsAdmin(!error && data === true);
    setChecking(false);
  }, []);

  useEffect(() => {
    checkRole();
    const { data: sub } = supabase.auth.onAuthStateChange(() => checkRole());
    return () => sub.subscription.unsubscribe();
  }, [checkRole]);

  const login = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    const { data: hasAdminRole, error: roleError } = await supabase.rpc('has_role', {
      _user_id: data.user.id,
      _role: 'admin',
    });

    if (roleError || !hasAdminRole) {
      await supabase.auth.signOut();
      setIsAdmin(false);
      setChecking(false);
      throw new Error('This account does not have admin access.');
    }

    setIsAdmin(true);
    setChecking(false);
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setIsAdmin(false);
  }, []);

  return { isAdmin, checking, login, logout };
}
