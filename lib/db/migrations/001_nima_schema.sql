-- Ni’ma v1.3 | Fresh PostgreSQL database only. Run once. Do not also import generated DBML DDL.
BEGIN;
CREATE TYPE user_role AS ENUM ('donor', 'charity', 'admin');
CREATE TYPE user_status AS ENUM ('pending', 'active', 'rejected', 'blocked');
CREATE TYPE org_type AS ENUM ('donor', 'charity');
CREATE TYPE donor_type AS ENUM ('wedding_hall', 'restaurant', 'caterer');
CREATE TYPE sponsor_type AS ENUM ('company', 'ngo');
CREATE TYPE food_type AS ENUM ('packaged', 'dry', 'bakery', 'cooked');
CREATE TYPE transport_type AS ENUM ('bicycle', 'car', 'van', 'refrigerated');
CREATE TYPE batch_status AS ENUM ('available', 'reserved', 'collected', 'expired', 'fallback', 'cancelled');
CREATE TYPE claim_status AS ENUM ('reserved', 'collected', 'cancelled', 'expired');
CREATE TYPE acceptance_source AS ENUM ('charity_app', 'admin_phone', 'admin_whatsapp');
CREATE TYPE photo_type AS ENUM ('pickup', 'delivery');
CREATE TYPE notification_type AS ENUM ('new_batch', 'batch_update', 'reminder', 'expired');
CREATE TABLE users (
  id bigserial PRIMARY KEY,
  full_name varchar(255) not null,
  phone varchar(255) not null unique,
  email varchar(255) not null unique,
  password_hash varchar(255) not null,
  role user_role not null,
  status user_status not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);
CREATE TABLE donor_profiles (
  user_id bigint PRIMARY KEY,
  donor_type donor_type not null,
  contact_person varchar(255) not null
);
CREATE TABLE charity_profiles (
  user_id bigint PRIMARY KEY,
  service_areas varchar(255) not null,
  contact_person varchar(255) not null,
  needed_meals integer null,
  needed_food_types text null,
  CHECK (needed_meals > 0)
);
CREATE TABLE admin_profiles (
  user_id bigint PRIMARY KEY,
  position varchar(255) not null
);
CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  user_id bigint null,
  action varchar(255) not null,
  entity_type varchar(255) not null,
  entity_id bigint not null,
  details text null,
  created_at timestamptz not null
);
CREATE TABLE organizations (
  id bigserial PRIMARY KEY,
  user_id bigint not null unique,
  org_type org_type not null,
  name varchar(255) not null,
  official_phone varchar(255) not null,
  address text not null,
  latitude decimal(10,7) not null,
  longitude decimal(10,7) not null,
  is_verified boolean not null DEFAULT false,
  verified_by bigint null,
  verified_at timestamptz null,
  logo_url varchar(500) null,
  description text null,
  social_link varchar(500) null,
  is_featured boolean not null DEFAULT false,
  public_display_consent boolean not null DEFAULT false,
  consented_at timestamptz null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);
CREATE TABLE vehicles (
  id bigserial PRIMARY KEY,
  organization_id bigint not null,
  transport_type transport_type not null,
  capacity integer not null,
  is_active boolean not null DEFAULT true,
  is_available boolean not null DEFAULT true,
  CHECK (capacity > 0)
);
CREATE TABLE notifications (
  id bigserial PRIMARY KEY,
  user_id bigint not null,
  batch_id bigint null,
  type notification_type not null,
  title varchar(255) not null,
  message text not null,
  is_read boolean not null DEFAULT false,
  created_at timestamptz not null
);
CREATE TABLE expected_surpluses (
  id bigserial PRIMARY KEY,
  donor_id bigint not null,
  event_datetime timestamptz not null,
  estimated_quantity integer null,
  notes text null,
  created_at timestamptz not null,
  CHECK (estimated_quantity > 0)
);
CREATE TABLE food_batches (
  id bigserial PRIMARY KEY,
  donor_id bigint not null,
  expected_surplus_id bigint null,
  title varchar(255) not null,
  description text null,
  image_url varchar(500) null,
  food_type food_type not null,
  estimated_quantity integer not null,
  pickup_window_start timestamptz not null,
  pickup_window_end timestamptz not null,
  required_transport transport_type not null,
  status batch_status not null,
  is_safety_hold boolean not null DEFAULT false,
  safety_hold_reason text null,
  location_address text not null,
  latitude decimal(10,7) not null,
  longitude decimal(10,7) not null,
  coordinator_phone varchar(255) not null,
  published_at timestamptz not null,
  cancel_reason text null,
  cancelled_by bigint null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  CHECK (estimated_quantity > 0 AND pickup_window_end > pickup_window_start)
);
CREATE TABLE food_safety_checklists (
  id bigserial PRIMARY KEY,
  batch_id bigint not null unique,
  is_unopened boolean not null,
  proper_storage boolean not null,
  within_safe_time boolean not null,
  prep_time timestamptz null,
  allergens text null,
  allergens_unknown boolean not null,
  storage_method varchar(255) not null,
  packaging_condition varchar(255) not null,
  is_previously_served boolean not null,
  confirmed_by bigint not null,
  confirmed_at timestamptz not null
);
CREATE TABLE claims (
  id bigserial PRIMARY KEY,
  batch_id bigint not null,
  charity_id bigint not null,
  vehicle_id bigint not null,
  status claim_status not null,
  acceptance_source acceptance_source not null,
  accepted_by bigint not null,
  release_reason text null,
  reserved_at timestamptz not null,
  expires_at timestamptz not null,
  released_at timestamptz null,
  collected_at timestamptz null,
  updated_at timestamptz not null,
  CHECK (expires_at > reserved_at)
);
CREATE TABLE handovers (
  id bigserial PRIMARY KEY,
  claim_id bigint not null unique,
  received_meal_count integer not null,
  variance_reason text null,
  notes text null,
  handover_time timestamptz not null,
  confirmed_by bigint not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  CHECK (received_meal_count > 0)
);
CREATE TABLE handover_photos (
  id bigserial PRIMARY KEY,
  handover_id bigint not null,
  photo_type photo_type not null,
  photo_url varchar(500) not null
);
CREATE TABLE sponsors (
  id bigserial PRIMARY KEY,
  name varchar(255) not null,
  sponsor_type sponsor_type not null,
  logo_url varchar(500) null,
  website_url varchar(500) null,
  is_featured boolean not null DEFAULT false,
  public_display_consent boolean not null DEFAULT false,
  status varchar(255) not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);
CREATE TABLE sponsorship_agreements (
  id bigserial PRIMARY KEY,
  sponsor_id bigint not null,
  start_date date not null,
  end_date date not null,
  budget decimal(16,4) not null,
  currency char(3) not null,
  fee_per_meal decimal(12,4) not null,
  status varchar(255) not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  CHECK (budget > 0 AND fee_per_meal > 0 AND end_date > start_date)
);
CREATE TABLE batch_funding (
  id bigserial PRIMARY KEY,
  batch_id bigint not null unique,
  agreement_id bigint not null,
  funded_meals integer not null,
  fee_per_meal_snapshot decimal(12,4) not null,
  amount decimal(16,4) not null,
  currency char(3) not null,
  created_at timestamptz not null,
  CHECK (funded_meals > 0 AND fee_per_meal_snapshot > 0 AND amount = funded_meals * fee_per_meal_snapshot)
);
ALTER TABLE donor_profiles ADD FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE charity_profiles ADD FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE admin_profiles ADD FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE audit_logs ADD FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE organizations ADD FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE organizations ADD FOREIGN KEY (verified_by) REFERENCES users(id);
ALTER TABLE vehicles ADD FOREIGN KEY (organization_id) REFERENCES organizations(id);
ALTER TABLE notifications ADD FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE notifications ADD FOREIGN KEY (batch_id) REFERENCES food_batches(id);
ALTER TABLE expected_surpluses ADD FOREIGN KEY (donor_id) REFERENCES organizations(id);
ALTER TABLE food_batches ADD FOREIGN KEY (donor_id) REFERENCES organizations(id);
ALTER TABLE food_batches ADD FOREIGN KEY (expected_surplus_id) REFERENCES expected_surpluses(id);
ALTER TABLE food_batches ADD FOREIGN KEY (cancelled_by) REFERENCES users(id);
ALTER TABLE food_safety_checklists ADD FOREIGN KEY (batch_id) REFERENCES food_batches(id);
ALTER TABLE food_safety_checklists ADD FOREIGN KEY (confirmed_by) REFERENCES users(id);
ALTER TABLE claims ADD FOREIGN KEY (batch_id) REFERENCES food_batches(id);
ALTER TABLE claims ADD FOREIGN KEY (charity_id) REFERENCES organizations(id);
ALTER TABLE claims ADD FOREIGN KEY (vehicle_id) REFERENCES vehicles(id);
ALTER TABLE claims ADD FOREIGN KEY (accepted_by) REFERENCES users(id);
ALTER TABLE handovers ADD FOREIGN KEY (claim_id) REFERENCES claims(id);
ALTER TABLE handovers ADD FOREIGN KEY (confirmed_by) REFERENCES users(id);
ALTER TABLE handover_photos ADD FOREIGN KEY (handover_id) REFERENCES handovers(id);
ALTER TABLE sponsorship_agreements ADD FOREIGN KEY (sponsor_id) REFERENCES sponsors(id);
ALTER TABLE batch_funding ADD FOREIGN KEY (batch_id) REFERENCES food_batches(id);
ALTER TABLE batch_funding ADD FOREIGN KEY (agreement_id) REFERENCES sponsorship_agreements(id);
CREATE UNIQUE INDEX one_active_batch ON claims(batch_id) WHERE status = 'reserved';
CREATE UNIQUE INDEX one_active_vehicle ON claims(vehicle_id) WHERE status = 'reserved';
CREATE UNIQUE INDEX one_active_agreement ON sponsorship_agreements(sponsor_id) WHERE status = 'active';
CREATE UNIQUE INDEX one_collection_per_batch ON claims(batch_id) WHERE status = 'collected';
COMMIT;