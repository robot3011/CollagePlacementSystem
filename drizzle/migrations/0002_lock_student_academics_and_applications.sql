DROP POLICY IF EXISTS campus_applications_apply ON public.campus_applications;
CREATE POLICY campus_applications_apply ON public.campus_applications FOR INSERT TO authenticated WITH CHECK (student_id = auth.uid() AND status = 'applied' AND offer_file_path IS NULL);

CREATE OR REPLACE FUNCTION public.protect_student_academic_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.placement_status := 'unplaced';
    RETURN NEW;
  END IF;
  IF auth.uid() = OLD.id AND (NEW.usn IS DISTINCT FROM OLD.usn OR NEW.course IS DISTINCT FROM OLD.course OR NEW.branch IS DISTINCT FROM OLD.branch OR NEW.section IS DISTINCT FROM OLD.section OR NEW.cgpa IS DISTINCT FROM OLD.cgpa OR NEW.placement_status IS DISTINCT FROM OLD.placement_status) THEN
    RAISE EXCEPTION 'Academic and placement details can only be updated by placement staff.';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_student_academic_fields() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS protect_student_academic_fields ON public.student_records;
CREATE TRIGGER protect_student_academic_fields BEFORE INSERT OR UPDATE ON public.student_records FOR EACH ROW EXECUTE FUNCTION public.protect_student_academic_fields();