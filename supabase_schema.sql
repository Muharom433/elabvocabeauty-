-- Schema e-Labvocabeauty (menumpang di database fitness / db2 dengan prefix elab_)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabel Users
CREATE TABLE IF NOT EXISTS public.elab_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nama text NOT NULL,
  nip text NOT NULL UNIQUE,
  wa text,
  role text NOT NULL DEFAULT 'admin',
  status text NOT NULL DEFAULT 'Menunggu Persetujuan',
  foto text,
  password text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Trigger auto-hash password dengan bcrypt (pgcrypto)
CREATE OR REPLACE FUNCTION public.elab_hash_password()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.password IS NOT NULL AND NEW.password <> '' AND NEW.password !~ '^\$2[aby]\$' THEN
    NEW.password := crypt(NEW.password, gen_salt('bf'));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_elab_hash_password ON public.elab_users;
CREATE TRIGGER trg_elab_hash_password
  BEFORE INSERT OR UPDATE OF password ON public.elab_users
  FOR EACH ROW
  EXECUTE FUNCTION public.elab_hash_password();

-- Kunci kolom password agar tidak bisa dibaca via REST API
REVOKE ALL ON public.elab_users FROM anon, authenticated;
GRANT SELECT (id, nama, nip, wa, role, status, foto, created_at) ON public.elab_users TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.elab_users TO anon, authenticated;

-- 2. Tabel Ruangan
CREATE TABLE IF NOT EXISTS public.elab_ruangan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nama text NOT NULL,
  kode text,
  kapasitas integer NOT NULL DEFAULT 0,
  deskripsi text,
  foto text,
  status text NOT NULL DEFAULT 'Tersedia',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.elab_ruangan TO anon, authenticated;

-- 3. Tabel Booking
CREATE TABLE IF NOT EXISTS public.elab_booking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.elab_users(id) ON DELETE SET NULL,
  pemohon text NOT NULL,
  ruangan_id uuid REFERENCES public.elab_ruangan(id) ON DELETE CASCADE,
  tanggal date NOT NULL,
  jam_mulai text NOT NULL,
  jam_selesai text NOT NULL,
  keperluan text NOT NULL,
  status text NOT NULL DEFAULT 'Menunggu Persetujuan',
  alasan_tolak text,
  sudah_bersih boolean NOT NULL DEFAULT false,
  foto_bersih text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.elab_booking TO anon, authenticated;

-- 4. Tabel Barang
CREATE TABLE IF NOT EXISTS public.elab_barang (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nama text NOT NULL,
  kategori text,
  jumlah integer NOT NULL DEFAULT 0,
  kondisi text NOT NULL DEFAULT 'Baik',
  kadaluarsa date,
  lokasi text,
  foto text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.elab_barang TO anon, authenticated;

-- 5. Tabel Usulan
CREATE TABLE IF NOT EXISTS public.elab_usulan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.elab_users(id) ON DELETE SET NULL,
  pemohon text NOT NULL,
  nama_barang text NOT NULL,
  jumlah integer NOT NULL DEFAULT 1,
  alasan text NOT NULL,
  harga numeric,
  foto_usulan text,
  status text NOT NULL DEFAULT 'Menunggu',
  alasan_tolak text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.elab_usulan TO anon, authenticated;

-- 6. Tabel Dokumen (SOP / SK)
CREATE TABLE IF NOT EXISTS public.elab_dokumen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nama text NOT NULL,
  file_data text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.elab_dokumen TO anon, authenticated;

-- 7. Tabel Surat Bebas Lab
CREATE TABLE IF NOT EXISTS public.elab_surat_bebas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nama_mahasiswa text NOT NULL,
  nim text NOT NULL,
  prodi text NOT NULL,
  wa text NOT NULL,
  keperluan text NOT NULL,
  status text NOT NULL DEFAULT 'Menunggu Persetujuan',
  nomor_surat text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.elab_surat_bebas TO anon, authenticated;

-- 8. RPC Autentikasi Aman (tanpa ekspos kolom password ke client)
CREATE OR REPLACE FUNCTION public.elab_authenticate_user(
  p_nama text,
  p_nip text,
  p_password text
)
RETURNS TABLE (
  id uuid,
  nama text,
  nip text,
  wa text,
  role text,
  status text,
  foto text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN QUERY
  SELECT u.id, u.nama, u.nip, u.wa, u.role, u.status, u.foto, u.created_at
  FROM public.elab_users u
  WHERE u.nip = p_nip
    AND lower(u.nama) = lower(p_nama)
    AND (
      u.password = crypt(p_password, u.password)
      OR u.password = p_password
    )
  LIMIT 1;
END;
$$;
GRANT EXECUTE ON FUNCTION public.elab_authenticate_user(text, text, text) TO anon, authenticated;

-- 9. RPC Auto-Expire Barang
CREATE OR REPLACE FUNCTION public.elab_update_expired_barang()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.elab_barang
  SET kondisi = 'Expired'
  WHERE kadaluarsa IS NOT NULL
    AND kadaluarsa < CURRENT_DATE
    AND kondisi <> 'Expired';
END;
$$;
GRANT EXECUTE ON FUNCTION public.elab_update_expired_barang() TO anon, authenticated;

-- 10. RPC Cek Konflik Booking
CREATE OR REPLACE FUNCTION public.elab_cek_konflik_booking(
  p_ruangan_id uuid,
  p_tanggal date,
  p_jam_mulai text,
  p_jam_selesai text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  has_conflict boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.elab_booking b
    WHERE b.ruangan_id = p_ruangan_id
      AND b.tanggal = p_tanggal
      AND b.status IN ('Menunggu Persetujuan', 'Disetujui')
      AND b.jam_mulai < p_jam_selesai
      AND b.jam_selesai > p_jam_mulai
  ) INTO has_conflict;
  RETURN has_conflict;
END;
$$;
GRANT EXECUTE ON FUNCTION public.elab_cek_konflik_booking(uuid, date, text, text) TO anon, authenticated;

-- 11. Storage bucket untuk foto ruangan/barang
INSERT INTO storage.buckets (id, name, public)
VALUES ('foto-items', 'foto-items', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'elab_foto_items_all'
  ) THEN
    CREATE POLICY elab_foto_items_all ON storage.objects
      FOR ALL TO anon, authenticated
      USING (bucket_id = 'foto-items')
      WITH CHECK (bucket_id = 'foto-items');
  END IF;
END $$;

-- 12. Akun Super Admin awal (ubah password setelah login pertama)
INSERT INTO public.elab_users (nama, nip, wa, role, status, password)
VALUES ('Super Admin', 'admin', '08123456789', 'superadmin', 'Disetujui', 'admin123')
ON CONFLICT (nip) DO NOTHING;

NOTIFY pgrst, 'reload schema';
