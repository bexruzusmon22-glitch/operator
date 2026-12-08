'use strict';
// Boshlang'ich savollar: operatorlar uchun 15 ta oson savol (Uzum karta bilan ishlash, mijoz bilan muloqot,
// xavfsizlik). Birinchi ishga tushganda bazaga yoziladi. Admin paneldan o'zgartirish va yangi savol qo'shish mumkin.
// Eslatma: karta shartlari (narx, limit, komissiya) bo'yicha savollar rasmiy ma'lumotga qarab yangilansin.
module.exports = [
  {
    text: 'Mijoz qo’ng’iroq qilganda operator birinchi navbatda nima qilishi kerak?',
    options: ['Darhol karta ochishni taklif qilish', 'Salomlashib, mijozning ehtiyojini so’rash', 'Suhbatni tugatish'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijoz kartaning shartlari haqida so’rasa, operator qanday javob berishi kerak?',
    options: ['Taxmin qilib aytish', 'Rasmiy ma’lumotga qarab aniq aytish', 'Javob bermaslik'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijoz SMS kodni aytishni so’rasa, operator nima qiladi?',
    options: ['Kodni tekshirib beradi', 'Hech qachon kodni so’ramaydi va aytmaydi', 'Faqat ishonchli mijozga aytadi'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijoz kartani ochishni xohlamasa, operator qanday davom etadi?',
    options: ['Qayta-qayta ko’ndirishga harakat qiladi', 'Rozi bo’lmasligini hurmat qilib, xushmuomala xayrlashadi', 'Mijozni ogohlantiradi'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijoz shikoyat qilsa, operator avval nima qilishi kerak?',
    options: ['Gapini bo’lib javob berish', 'Tinch tinglab, muammoni tushunishga harakat qilish', 'Shikoyatni e’tiborsiz qoldirish'],
    correct: 1,
    image: '',
  },
  {
    text: 'Operator javobini bilmasa, nima qilishi kerak?',
    options: ['O’zi o’ylab topib javob berishi', '“Bilmayman, tekshirib aytaman” deb, keyin aniq javob berishi', 'Mijozni boshqa joyga yuborib qo’yishi'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijozning shaxsiy ma’lumotlari (pasport, karta raqami) bilan nima qilish kerak?',
    options: ['Ularni daftarga yozib olish', 'Faqat ish uchun kerakli joyda va xavfsiz ishlatish', 'Do’stlarga ulashish'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijoz “bank xodimiman” deb qo’ng’iroq qilib, kartasi haqida so’rasa, operator nima qilishi kerak?',
    options: ['Hamma ma’lumotni aytish', 'Ma’lumot bermay, rasmiy tizim orqali tekshirish', 'Mijozga karta raqamini aytish'],
    correct: 1,
    image: '',
  },
  {
    text: 'Operator mijozga kartaning foydasi haqida qanday gapirishi kerak?',
    options: ['Faqat ijobiy tomonlarini, kamchiliklarini yashirib', 'Haqiqatdagi shartlar va imkoniyatlarni halol aytib', 'Mijozni qo’rqitib'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijoz noto’g’ri telefon raqamini bergan bo’lsa, operator nima qiladi?',
    options: ['Raqamni o’zi o’zgartirib qo’yadi', 'Raqamni mijoz bilan birga qayta tekshiradi', 'Arizani bekor qiladi'],
    correct: 1,
    image: '',
  },
  {
    text: 'Suhbat oxirida operator nima qilishi kerak?',
    options: ['Suhbatni shoshilib uzish', 'Qilingan ishni qisqacha aytib, mijozga rahmat aytish', 'Mijozdan baho so’ramasdan chiqish'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijozning karta bloklangan bo’lsa, operator qanday yo’l tutadi?',
    options: ['Bloklashni o’zi bekor qiladi', 'Rasmiy qo’llab-quvvatlash yo’lini tushuntiradi', 'Mijozga kartaning parolini aytadi'],
    correct: 1,
    image: '',
  },
  {
    text: 'Mijoz o’zini tanishtirgan operator bo’lsa, bu nima uchun muhim?',
    options: ['Operator ismini va vazifasini aytishi halollik va ishonch uchun', 'Hech qanday ahamiyati yo’q', 'Operator o’z ismini yashirishi kerak'],
    correct: 0,
    image: '',
  },
  {
    text: 'Operatorning ishi bo’yicha to’g’ri xulq qaysi?',
    options: ['Mijozga bosim o’tkazish', 'Xushmuomala, sabr bilan va halol gaplashish', 'Ovozni baland qilish'],
    correct: 1,
    image: '',
  },
  {
    text: 'Karta ochish jarayonida mijoz o’z ma’lumotlarini kimga kiritishi kerak?',
    options: ['Operatorga og’zaki aytib', 'O’zi rasmiy ilova yoki tizimda, o’zi kiritib', 'Do’stiga kiritib berib'],
    correct: 1,
    image: '',
  },
];
