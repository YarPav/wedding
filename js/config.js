// Настройки сайта
window.SITE = {
  // Адрес веб-приложения Google Apps Script, которое пишет ответы анкеты в таблицу (см. google-sheets/ИНСТРУКЦИЯ.md)
  sheetUrl: 'https://script.google.com/macros/s/AKfycbzkm8vCxus6eV0MBMaOA-B4dE1GVGTiBYPr-0m1CrMficYDteDQxhlSrWR1FwP5wao3Ww/exec',
  // Сколько взрослых и детей можно указать в одной анкете
  maxGuests: 6, maxChildren: 5,
  // Срок ответа: после этого момента анкета закрывается (то же значение стоит в Code.gs, DEADLINE)
  deadline: '2027-04-01T23:59:59+05:00', deadlineText: '1 апреля 2027 года',
  // Момент, до которого считает таймер: 9 октября 2027, 15:00 по Екатеринбургу (начало программы)
  date: '2027-10-09T15:00:00+05:00',
  // Карта: виджет Яндекс Карт с карточкой отеля «Гринвальд by Usta Hotels» (oid — его номер в Яндекс Картах).
  // Карточку Яндекс показывает, только если окно карты не ниже ~440 px.
  mapUrl: 'https://yandex.ru/map-widget/v1/?ll=60.712532%2C56.424&mode=search&oid=205937841602&ol=biz&z=14'
};
