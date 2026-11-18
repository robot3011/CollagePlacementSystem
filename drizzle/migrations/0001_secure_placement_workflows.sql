CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.placement_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.placement_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.placement_role) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_placement_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'placement_admin') OR public.has_role(_user_id, 'management')
$$;
REVOKE ALL ON FUNCTION public.is_placement_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_placement_staff(uuid) TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated;
DROP POLICY IF EXISTS user_roles_read_self_or_staff ON public.user_roles;
CREATE POLICY user_roles_read_self_or_staff ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_placement_staff(auth.uid()));

DROP POLICY IF EXISTS student_records_select ON public.student_records;
DROP POLICY IF EXISTS student_records_insert_self ON public.student_records;
DROP POLICY IF EXISTS student_records_update_self ON public.student_records;
DROP POLICY IF EXISTS student_records_admin_update ON public.student_records;
DROP POLICY IF EXISTS student_records_read ON public.student_records;
CREATE POLICY student_records_read ON public.student_records FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_placement_staff(auth.uid()));
CREATE POLICY student_records_insert_self ON public.student_records FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY student_records_update_self ON public.student_records FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY student_records_admin_update ON public.student_records FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'placement_admin')) WITH CHECK (public.has_role(auth.uid(), 'placement_admin'));

DROP POLICY IF EXISTS placement_companies_read ON public.placement_companies;
DROP POLICY IF EXISTS placement_companies_admin_insert ON public.placement_companies;
DROP POLICY IF EXISTS placement_companies_admin_update ON public.placement_companies;
DROP POLICY IF EXISTS placement_companies_admin_delete ON public.placement_companies;
CREATE POLICY placement_companies_read ON public.placement_companies FOR SELECT TO authenticated USING (is_active OR public.is_placement_staff(auth.uid()));
CREATE POLICY placement_companies_admin_insert ON public.placement_companies FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'placement_admin') AND created_by = auth.uid());
CREATE POLICY placement_companies_admin_update ON public.placement_companies FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'placement_admin')) WITH CHECK (public.has_role(auth.uid(), 'placement_admin'));
CREATE POLICY placement_companies_admin_delete ON public.placement_companies FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'placement_admin'));

DROP POLICY IF EXISTS campus_applications_read ON public.campus_applications;
DROP POLICY IF EXISTS campus_applications_apply ON public.campus_applications;
DROP POLICY IF EXISTS campus_applications_admin_update ON public.campus_applications;
DROP POLICY IF EXISTS campus_applications_admin_delete ON public.campus_applications;
CREATE POLICY campus_applications_read ON public.campus_applications FOR SELECT TO authenticated USING (student_id = auth.uid() OR public.is_placement_staff(auth.uid()));
CREATE POLICY campus_applications_apply ON public.campus_applications FOR INSERT TO authenticated WITH CHECK (student_id = auth.uid());
CREATE POLICY campus_applications_admin_update ON public.campus_applications FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'placement_admin')) WITH CHECK (public.has_role(auth.uid(), 'placement_admin'));
CREATE POLICY campus_applications_admin_delete ON public.campus_applications FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'placement_admin'));

DROP POLICY IF EXISTS off_campus_applications_read ON public.off_campus_applications;
DROP POLICY IF EXISTS off_campus_applications_insert_self ON public.off_campus_applications;
DROP POLICY IF EXISTS off_campus_applications_update_self ON public.off_campus_applications;
DROP POLICY IF EXISTS off_campus_applications_admin_update ON public.off_campus_applications;
DROP POLICY IF EXISTS off_campus_applications_admin_delete ON public.off_campus_applications;
CREATE POLICY off_campus_applications_read ON public.off_campus_applications FOR SELECT TO authenticated USING (student_id = auth.uid() OR public.is_placement_staff(auth.uid()));
CREATE POLICY off_campus_applications_insert_self ON public.off_campus_applications FOR INSERT TO authenticated WITH CHECK (student_id = auth.uid());
CREATE POLICY off_campus_applications_update_self ON public.off_campus_applications FOR UPDATE TO authenticated USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());
CREATE POLICY off_campus_applications_admin_update ON public.off_campus_applications FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'placement_admin')) WITH CHECK (public.has_role(auth.uid(), 'placement_admin'));
CREATE POLICY off_campus_applications_admin_delete ON public.off_campus_applications FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'placement_admin'));

CREATE OR REPLACE FUNCTION public.enforce_campus_application_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  student_cgpa numeric;
  target_tier public.placement_tier;
  target_cutoff numeric;
  target_active boolean;
  accepted_count integer;
  highest_accepted_tier public.placement_tier;
BEGIN
  SELECT cgpa INTO student_cgpa FROM public.student_records WHERE id = NEW.student_id;
  IF student_cgpa IS NULL THEN RAISE EXCEPTION 'Complete your student registration before applying.'; END IF;
  SELECT tier, eligibility_cgpa, is_active INTO target_tier, target_cutoff, target_active FROM public.placement_companies WHERE id = NEW.company_id;
  IF target_tier IS NULL OR NOT target_active THEN RAISE EXCEPTION 'This drive is no longer open.'; END IF;
  IF student_cgpa < target_cutoff THEN RAISE EXCEPTION 'Your CGPA does not meet this drive’s eligibility requirement.'; END IF;
  IF TG_OP = 'INSERT' OR NEW.status = 'accepted' THEN
    SELECT count(*), max(c.tier) INTO accepted_count, highest_accepted_tier
      FROM public.campus_applications a JOIN public.placement_companies c ON c.id = a.company_id
      WHERE a.student_id = NEW.student_id AND a.status = 'accepted' AND a.id IS DISTINCT FROM NEW.id;
    IF accepted_count >= 2 THEN RAISE EXCEPTION 'The maximum of two accepted campus offers has been reached.'; END IF;
    IF TG_OP = 'INSERT' AND highest_accepted_tier IS NOT NULL AND target_tier < highest_accepted_tier THEN
      RAISE EXCEPTION 'You can only apply to a drive at the same or a higher tier than your accepted offer.';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_campus_application_rules() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS campus_application_rules ON public.campus_applications;
CREATE TRIGGER campus_application_rules BEFORE INSERT OR UPDATE OF status ON public.campus_applications FOR EACH ROW EXECUTE FUNCTION public.enforce_campus_application_rules();

CREATE OR REPLACE FUNCTION public.sync_student_placement_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.student_records SET placement_status = CASE WHEN EXISTS (SELECT 1 FROM public.campus_applications WHERE student_id = NEW.student_id AND status = 'accepted') THEN 'placed' ELSE 'unplaced' END, updated_at = now() WHERE id = NEW.student_id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_student_placement_status() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS campus_application_status_sync ON public.campus_applications;
CREATE TRIGGER campus_application_status_sync AFTER INSERT OR UPDATE OF status ON public.campus_applications FOR EACH ROW EXECUTE FUNCTION public.sync_student_placement_status();

DROP POLICY IF EXISTS placement_offer_letters_read ON storage.objects;
DROP POLICY IF EXISTS placement_offer_letters_admin_insert ON storage.objects;
DROP POLICY IF EXISTS placement_offer_letters_admin_update ON storage.objects;
DROP POLICY IF EXISTS placement_offer_letters_admin_delete ON storage.objects;
CREATE POLICY placement_offer_letters_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'placement-offer-letters' AND (public.has_role(auth.uid(), 'placement_admin') OR (storage.foldername(name))[1] = auth.uid()::text));
CREATE POLICY placement_offer_letters_admin_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'placement-offer-letters' AND public.has_role(auth.uid(), 'placement_admin'));
CREATE POLICY placement_offer_letters_admin_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'placement-offer-letters' AND public.has_role(auth.uid(), 'placement_admin')) WITH CHECK (bucket_id = 'placement-offer-letters' AND public.has_role(auth.uid(), 'placement_admin'));
CREATE POLICY placement_offer_letters_admin_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'placement-offer-letters' AND public.has_role(auth.uid(), 'placement_admin'));