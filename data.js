const THAI_MONTHS = [
  { num: 1, full: "มกราคม", short: "ม.ค." },
  { num: 2, full: "กุมภาพันธ์", short: "ก.พ." },
  { num: 3, full: "มีนาคม", short: "มี.ค." },
  { num: 4, full: "เมษายน", short: "เม.ย." },
  { num: 5, full: "พฤษภาคม", short: "พ.ค." },
  { num: 6, full: "มิถุนายน", short: "มิ.ย." },
  { num: 7, full: "กรกฎาคม", short: "ก.ค." },
  { num: 8, full: "สิงหาคม", short: "ส.ค." },
  { num: 9, full: "กันยายน", short: "ก.ย." },
  { num: 10, full: "ตุลาคม", short: "ต.ค." },
  { num: 11, full: "พฤศจิกายน", short: "พ.ย." },
  { num: 12, full: "ธันวาคม", short: "ธ.ค." }
];

const DEFAULT_SETTINGS = {
  hospital: "โรงพยาบาลชาติตระการ",
  department: "เภสัชกรรม",
  fullName: "อนุพงศ์ แหวนสุข",
  position: "เภสัชกรชำนาญการ",
  minScore: 1440,
  defaultWeight: 0.68,
  defaultComp: 2200,
  headName: "นางพนารัตน์ บูรณะขนอาภา",
  headPosition: "เภสัชกรชำนาญการพิเศษ",
  financeName: "นางณัฐณิชา สืบบุญ",
  financePosition: "นักวิชาการเงินและบัญชี",
  summaryCheckerName: "นางพนารัตน์ บูรณะขนอาภา",
  summaryCheckerPosition: "เภสัชกรชำนาญการพิเศษ",
  pharmacists: [
    "1.ภญ.พัชรีวรรณ สิงห์คำ",
    "2.ภก.อนุพงศ์ แหวนสุข",
    "3.ภญ.อภิญญา เงินฝรั่ง",
    "4.ภญ.สุรีวัฒน์ คชนิล"
  ],
  customCriteriaRows: null
};

const SEED_RECORDS = [];
