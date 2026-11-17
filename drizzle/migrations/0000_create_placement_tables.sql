CREATE TYPE public.placement_role AS ENUM ('placement_admin', 'management');
CREATE TYPE public.placement_tier AS ENUM ('mass', 'core', 'dream');
CREATE TYPE public.campus_application_status AS ENUM ('applied', 'shortlisted', 'selected', 'offer_received', 'accepted', 'rejected');
CREATE TYPE public.off_campus_status AS ENUM ('saved', 'applied', 'interview', 'offer', 'rejected');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.placement_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.student_records (
  id uuid PRIMARY KEY,
  usn text NOT NULL UNIQUE,
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  course text NOT NULL,
  branch text NOT NULL,
  section text NOT NULL,
  cgpa numeric(4,2) NOT NULL CHECK (cgpa >= 0 AND cgpa <= 10),
  placement_status text NOT NULL DEFAULT 'unplaced' CHECK (placement_status IN ('unplaced', 'placed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_records TO authenticated;
GRANT ALL ON public.student_records TO service_role;
ALTER TABLE public.student_records ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.placement_companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name text NOT NULL,
  tier public.placement_tier NOT NULL,
  job_role text NOT NULL,
  job_description text NOT NULL,
  eligibility_cgpa numeric(4,2) NOT NULL CHECK (eligibility_cgpa >= 0 AND eligibility_cgpa <= 10),
  drive_date date NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.placement_companies TO authenticated;
GRANT ALL ON public.placement_companies TO service_role;
ALTER TABLE public.placement_companies ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.campus_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.student_records(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.placement_companies(id) ON DELETE RESTRICT,
  status public.campus_application_status NOT NULL DEFAULT 'applied',
  offer_file_path text,
  applied_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, company_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campus_applications TO authenticated;
GRANT ALL ON public.campus_applications TO service_role;
ALTER TABLE public.campus_applications ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.off_campus_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.student_records(id) ON DELETE CASCADE,
  company_name text NOT NULL,
  job_role text NOT NULL,
  status public.off_campus_status NOT NULL DEFAULT 'saved',
  applied_at date NOT NULL DEFAULT CURRENT_DATE,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.off_campus_applications TO authenticated;
GRANT ALL ON public.off_campus_applications TO service_role;
ALTER TABLE public.off_campus_applications ENABLE ROW LEVEL SECURITY;

CREATE INDEX student_records_branch_section_idx ON public.student_records (branch, section);
CREATE INDEX campus_applications_student_status_idx ON public.campus_applications (student_id, status);
CREATE INDEX campus_applications_company_status_idx ON public.campus_applications (company_id, status);
CREATE INDEX off_campus_applications_student_status_idx ON public.off_campus_applications (student_id, status);
CREATE INDEX placement_companies_tier_date_idx ON public.placement_companies (tier, drive_date);