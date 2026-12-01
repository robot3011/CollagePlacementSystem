CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.placement_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT auth.uid() = _user_id
    AND EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = _user_id
        AND role = _role
    )
$function$;

CREATE OR REPLACE FUNCTION public.is_placement_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT auth.uid() = _user_id
    AND (
      public.has_role(_user_id, 'placement_admin'::public.placement_role)
      OR public.has_role(_user_id, 'management'::public.placement_role)
    )
$function$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.placement_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.placement_role) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.is_placement_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_placement_staff(uuid) TO authenticated, service_role;