CREATE OR REPLACE FUNCTION public.handle_student_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.raw_user_meta_data ? 'usn' THEN
    INSERT INTO public.student_records (id, usn, full_name, email, course, branch, section, cgpa)
    VALUES (
      NEW.id,
      upper(trim(NEW.raw_user_meta_data->>'usn')),
      trim(NEW.raw_user_meta_data->>'full_name'),
      lower(NEW.email),
      trim(NEW.raw_user_meta_data->>'course'),
      trim(NEW.raw_user_meta_data->>'branch'),
      upper(trim(NEW.raw_user_meta_data->>'section')),
      (NEW.raw_user_meta_data->>'cgpa')::numeric
    );
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_student_signup() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS on_auth_user_created_student ON auth.users;
CREATE TRIGGER on_auth_user_created_student AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_student_signup();