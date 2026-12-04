// ตั้งค่าการเชื่อมต่อฐานข้อมูล (Supabase) — ดู README ข้อ 2
// ค่า anon key เป็นกุญแจสาธารณะ ใส่ในไฟล์นี้ได้ ความปลอดภัยควบคุมโดยกฎ RLS ใน sql/schema.sql
// ถ้าเว้นว่างไว้ ระบบจะทำงานในโหมดทดลอง (บันทึกสถานะในเครื่องผู้ใช้เท่านั้น)
window.APP_CONFIG = {
  SUPABASE_URL: "https://qwynxewpsnqogxwhcinl.supabase.co",       // เช่น "https://xxxxxxxx.supabase.co"
  SUPABASE_ANON_KEY: "sb_publishable_EP7wFCp13fOAYPU10ReSqg_jOmWc4-y",  // คีย์ anon public
  ORG_NAME: "องค์การบริหารส่วนตำบลตาคลี"
};
