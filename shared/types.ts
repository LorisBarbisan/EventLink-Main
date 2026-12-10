// Shared types across the application
export interface User {
  id: number;
  email: string;
  password?: string | null;
  role: "freelancer" | "recruiter" | "admin";
  first_name: string | null;
  last_name: string | null;
  email_verified: boolean;
  email_verification_token?: string | null;
  email_verification_expires?: Date | null;
  password_reset_token?: string | null;
  password_reset_expires?: Date | null;
  auth_provider?: "email" | "google" | "facebook" | "linkedin";
  subscription_tier?: "free" | "pro" | null;
  id_verified?: boolean | null;
  google_id?: string | null;
  facebook_id?: string | null;
  linkedin_id?: string | null;
  profile_photo_url?: string | null;
  last_login_method?: "email" | "google" | "facebook" | "linkedin";
  last_login_at?: Date | null;
  created_at: string | Date;
  updated_at: string | Date;
  companyId?: number;
  teamRole?: string | null;
  isTeamMember?: boolean;
}

export interface FreelancerProfile {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  title?: string;
  superpower?: string;
  bio?: string;
  location?: string;
  country?: string;
  state_province?: string;
  experience_years?: number;
  skills: string[];
  linkedin_url?: string;
  website_url?: string;
  availability_status: "available" | "busy" | "unavailable";
  profile_is_public?: boolean;
  profile_photo_url?: string;
  cv_file_name?: string;
  cv_file_type?: string;
  cv_file_size?: number;
  cv_file_url?: string;
  created_at: string;
  updated_at: string;
}

export interface RecruiterProfile {
  id: number;
  user_id: number;
  company_name: string;
  contact_name: string;
  company_type: string;
  location: string;
  country?: string;
  state_province?: string;
  description: string;
  website_url?: string;
  linkedin_url?: string;
  company_logo_url?: string;
  created_at: string;
  updated_at: string;
}

export interface Job {
  id: number;
  recruiter_id: number;
  posted_by_user_id?: number | null;
  is_freelancer_posted?: boolean;
  title: string;
  company: string;
  location: string;
  country?: string;
  currency?: string;
  type: string;
  rate: string;
  description: string;
  event_date: string;
  end_date?: string;
  // Job duration fields
  duration_type?: "time" | "days" | "hours" | null;
  start_time?: string;
  end_time?: string;
  days?: number;
  hours?: number;
  status:
    | "enquiry_quote"
    | "pencil"
    | "provisional"
    | "confirmed"
    | "in_progress"
    | "completed"
    | "cancelled";
  is_published: boolean;
  external_id?: string;
  external_source?: string;
  external_url?: string;
  posted_date?: string;
  job_number?: string | null;
  external_job_ref?: string | null;
  created_at: string;
  updated_at: string;
  // enriched by getFreelancerPostedJobs
  application_count?: number;
  shortlisted_count?: number;
  hired_count?: number;
}

export interface JobApplication {
  id: number;
  job_id: number;
  freelancer_id: number;
  status: "applied" | "pending" | "reviewed" | "rejected" | "hired" | "invited" | "declined";
  cover_letter?: string;
  rejection_message?: string;
  applied_at: string;
  updated_at: string;
  freelancer_profile?: FreelancerProfile;
  job_title?: string;
  job_company?: string;
  recruiter_id?: number | null;
  job_is_freelancer_posted?: boolean;
  job_posted_by_user_id?: number | null;
  rating_id?: number;
  rating?: number;
  review?: string;
  has_requested_rating?: boolean;
  invitation_message?: string;
  freelancer_response?: string;
}

export interface Message {
  id: number;
  sender_id: number;
  receiver_id: number;
  content: string;
  is_read: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationState {
  lastViewedApplications: number;
  lastViewedJobs: number;
  lastViewedMessages: number;
}

// Form state interfaces
export interface FreelancerFormData {
  first_name: string;
  last_name: string;
  title: string;
  superpower: string;
  bio: string;
  location: string;
  country: string;
  state_province: string;
  experience_years: string;
  skills: string[];
  linkedin_url: string;
  website_url: string;
  availability_status: "available" | "busy" | "unavailable";
  profile_photo_url: string;
  phone?: string;
  contact_email?: string;
  card_dark_mode?: boolean;
  profile_theme?: {
    accent?: string;
    font?: "inter" | "playfair" | "poppins" | "space-grotesk";
    section_order?: string[];
    hidden_sections?: string[];
  };
}

export interface RecruiterFormData {
  company_name: string;
  contact_name: string;
  company_type: string;
  location: string;
  country: string;
  state_province: string;
  description: string;
  website_url: string;
  linkedin_url: string;
  company_logo_url: string;
}

export interface JobFormData {
  title: string;
  location: string;
  country?: string;
  currency?: string;
  rate: string;
  description: string;
  event_date: string; // Start date (mandatory)
  end_date?: string; // End date (optional)
  start_time?: string; // Start time (optional)
  end_time?: string; // End time (optional)
  positions?: string; // How many people the job needs (1–50)
}
