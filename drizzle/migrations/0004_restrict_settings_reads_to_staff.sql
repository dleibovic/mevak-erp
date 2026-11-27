DROP POLICY IF EXISTS "read role menu access" ON public.role_menu_access;
CREATE POLICY "read role menu access" ON public.role_menu_access FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = (select auth.uid())));
DROP POLICY IF EXISTS "read sequence settings" ON public.sequence_settings;
CREATE POLICY "read sequence settings" ON public.sequence_settings FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = (select auth.uid())));