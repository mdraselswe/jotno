-- A long demo prescription (14 medicines, two printed A4 pages) for testing print:
-- Farhana Akter (owner@demo.jotno.test) and Dr. Nusrat Jahan about Bagha, a follow-up of
-- their 14 November chat (so it shows "Follow-up of" and the copy-medicines button).
-- Open it at /chat/7d1e4c2a-9b3f-4e8a-a5c6-2f0b8d4e6a1c/prescription/ (owner or vet).
-- Run after 02_demo.sql, and again after anything that clears the demo consults
-- (a demo-activity seed deletes every demo consult first). Safe to run twice.

insert into public.consults (id, owner_id, provider_id, patient_id, status, fee, commission, kind, summary,
  follow_up_of, created_at, opened_at, first_reply_at, closes_at, closed_at)
select '7d1e4c2a-9b3f-4e8a-a5c6-2f0b8d4e6a1c', '9d7baf9e-8e0f-53e7-8091-d8d9a5226b24',
  '5f0c5b16-f261-57b4-af4c-7cc800966d25', '319eb689-1995-5ffe-ab09-3d924a71bb76', 'closed', 40000, 4000, 'full',
  'বাঘার সারা গায়ে চুলকানি, পিঠে লোম পড়ে লাল দাগ, দুই কানে দুর্গন্ধ আর মাথা ঝাঁকায়। দুই সপ্তাহ ধরে।',
  (select id from public.consults where id = '913a1602-7415-526d-a3a8-ace7883e1a4c'),
  now() - interval '3 hours', now() - interval '3 hours', now() - interval '170 minutes',
  now() - interval '1 hour', now() - interval '1 hour'
where exists (select 1 from public.patients where id = '319eb689-1995-5ffe-ab09-3d924a71bb76')
  and exists (select 1 from public.providers where id = '5f0c5b16-f261-57b4-af4c-7cc800966d25')
on conflict (id) do update set follow_up_of = excluded.follow_up_of;

insert into public.prescriptions (id, consult_id, provider_id, patient_id, diagnosis, items, advice, follow_up_days,
  created_at, updated_at)
select 'c4a9e2f1-6d8b-4b3a-9e7c-1a5f3d2b8e60', '7d1e4c2a-9b3f-4e8a-a5c6-2f0b8d4e6a1c',
  '5f0c5b16-f261-57b4-af4c-7cc800966d25', '319eb689-1995-5ffe-ab09-3d924a71bb76',
  'ব্যাকটেরিয়াল পায়োডার্মা ও মালাসেজিয়া কানের সংক্রমণ (দুই কানে), সাথে কৃমি সন্দেহ',
  '[{"name":"Cephalexin 500 mg capsule","dose":"১ ক্যাপসুল","frequency":"দিনে দুবার খাবারের পর","days":14,"productId":null,"note":"পুরো কোর্স শেষ করবেন, ভালো হয়ে গেলেও থামাবেন না।"},{"name":"Prednisolone 5 mg tablet","dose":"২ ট্যাবলেট","frequency":"সকালে একবার খাবারের পর","days":5,"productId":null,"note":"৫ দিন পর ১ ট্যাবলেট করে আরও ৫ দিন, তারপর বন্ধ।"},{"name":"Cetirizine 10 mg tablet","dose":"১ ট্যাবলেট","frequency":"রাতে একবার","days":10,"productId":null,"note":"ঘুম ঘুম ভাব হতে পারে।"},{"name":"Chlorhexidine 4% shampoo","dose":"অল্প পরিমাণ","frequency":"সপ্তাহে ২ বার গোসলে, ১০ মিনিট রেখে ধুয়ে ফেলুন","days":28,"productId":null},{"name":"Otomax ear drops","dose":"৪ ফোঁটা প্রতি কানে","frequency":"দিনে দুবার","days":7,"productId":null,"note":"দেওয়ার আগে কান তুলো দিয়ে আলতো করে মুছে নিন।"},{"name":"Ear cleaner (Epi-Otic)","dose":"কান ভরে","frequency":"দিনে একবার, ড্রপের ৩০ মিনিট আগে","days":7,"productId":null},{"name":"Ivermectin 1% injection","dose":"০.৩৬ মিলি","frequency":"একবার, ক্লিনিকে চামড়ার নিচে","days":1,"productId":null,"note":"শুধু ভেট বা প্রশিক্ষিত কারো হাতে দেবেন।"},{"name":"Praziquantel + Pyrantel (Drontal Plus)","dose":"১ ট্যাবলেট","frequency":"একবার, খালি পেটে নয়","days":1,"productId":null,"note":"১৪ দিন পর আরেকবার।"},{"name":"Omeprazole 20 mg capsule","dose":"১ ক্যাপসুল","frequency":"সকালে খাবারের ৩০ মিনিট আগে","days":7,"productId":null,"note":"প্রেডনিসোলন চলাকালীন পেট রক্ষার জন্য।"},{"name":"Omega-3 fish oil 1000 mg","dose":"১ ক্যাপসুল","frequency":"দিনে একবার খাবারের সাথে","days":30,"productId":null},{"name":"Vitamin B-complex syrup","dose":"৫ মিলি","frequency":"দিনে একবার","days":14,"productId":null},{"name":"Zinc + Biotin supplement","dose":"১ ট্যাবলেট","frequency":"দিনে একবার","days":30,"productId":null,"note":"লোম পড়া কমাতে।"},{"name":"Silver sulfadiazine 1% cream","dose":"পাতলা প্রলেপ","frequency":"দিনে দুবার ক্ষতের ওপর","days":7,"productId":null,"note":"লাগানোর পর ১০ মিনিট চাটতে দেবেন না।"},{"name":"E-collar (cone)","dose":"সবসময় পরা","frequency":"ঘুমের সময়ও","days":10,"productId":null,"note":"ক্ষত না শুকানো পর্যন্ত খুলবেন না।"}]'::jsonb,
  'গোসলের পর পুরো শরীর ভালো করে শুকিয়ে নিন; ভেজা লোম থেকে আবার সংক্রমণ হয়।
বিছানা আর কম্বল গরম পানিতে ধুয়ে রোদে শুকান, সপ্তাহে একবার।
বাড়ির অন্য কুকুর-বিড়ালকেও কৃমির ওষুধ দিন।
চুলকানি না কমলে, কান থেকে দুর্গন্ধ বা পুঁজ এলে, বা খাওয়া কমে গেলে সাথে সাথে জানাবেন।
প্রেডনিসোলন হঠাৎ বন্ধ করবেন না; ডোজ যেমন লেখা তেমন কমাবেন।',
  14, now() - interval '70 minutes', now() - interval '70 minutes'
where exists (select 1 from public.consults where id = '7d1e4c2a-9b3f-4e8a-a5c6-2f0b8d4e6a1c')
on conflict (consult_id) do update set items = excluded.items, advice = excluded.advice, diagnosis = excluded.diagnosis;
