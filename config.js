// ไฟล์ตั้งค่าการเชื่อมต่อ Supabase — วางไว้ข้าง index.html (โฟลเดอร์เดียวกัน)
// แก้ 2 บรรทัดด้านล่าง แล้วอัปโหลดทับไฟล์นี้บน GitHub ไม่ต้องแก้หรือสร้าง index.html ใหม่
// ค่าทั้งสองดูได้ที่ Supabase > Project Settings > API
//   SUPABASE_URL      = "Project URL"       เช่น https://abcdxyz.supabase.co
//   SUPABASE_ANON_KEY = "anon public" key   (ขึ้นต้นด้วย eyJ... ห้ามใช้ service_role)
(function (my) {
  var a = window.APP_CONFIG = window.APP_CONFIG || {};
  for (var k in my) if (my[k]) a[k] = my[k];   // ใช้เฉพาะค่าที่กรอกไว้
})({
  SUPABASE_URL: "https://qwynxewpsnqogxwhcinl.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_EP7wFCp13fOAYPU10ReSqg_jOmWc4-y",
  ORG_NAME: "องค์การบริหารส่วนตำบลตาคลี"
});
