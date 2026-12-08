/**
 * राजपुरा पंचायत – समस्या फॉर्म बनाएँ और मौजूदा शीट से जोड़ें
 * Paste into https://script.google.com (New project), signed in as the sheet owner, then Run → createRajpuraForm.
 * Only creates a form in your Drive + links it to the existing sheet (adds a "Form Responses" tab). Nothing is shared/published.
 */
function createRajpuraForm() {
  var SHEET_ID = 'YOUR_GOOGLE_SHEET_ID';
  var form = FormApp.create('राजपुरा पंचायत – अपनी समस्या दर्ज करें');
  form.setDescription(
    'राम-राम सा! 🙏\n' +
    'ग्राम पंचायत राजपुरा (जिला चूरू) के हर वार्ड की समस्या हमारे लिए ज़रूरी है।\n' +
    'नीचे अपनी समस्या लिखें – हमारी टीम इसे दर्ज करके आप तक पहुँचेगी।\n' +
    'फोटो या वॉइस नोट भेजना हो तो WhatsApp करें: 90241 36786\n' +
    '– आपणो अलीशेर, राजपुरा का बेटा');
  form.setCollectEmail(false);
  form.setLimitOneResponsePerUser(false);
  form.setAllowResponseEdits(false);
  form.setConfirmationMessage(
    'धन्यवाद! 🙏 आपकी समस्या दर्ज हो गई है।\nहमारी टीम जल्द ही आपसे संपर्क करेगी।\n' +
    'फोटो या वॉइस नोट भेजने के लिए WhatsApp करें: 90241 36786\n– आपणो अलीशेर, राजपुरा का बेटा 🦁');

  form.addTextItem().setTitle('आपका नाम').setRequired(true);

  form.addTextItem().setTitle('मोबाइल नंबर').setRequired(true)
    .setValidation(FormApp.createTextValidation()
      .requireTextMatchesPattern('^[6-9][0-9]{9}$')
      .setHelpText('कृपया 10 अंकों का सही मोबाइल नंबर लिखें').build());

  var wards = [];
  for (var i = 1; i <= 17; i++) wards.push('वार्ड ' + i);
  var ward = form.addListItem().setTitle('आपका वार्ड चुनें').setChoiceValues(wards).setRequired(true);

  form.addMultipleChoiceItem().setTitle('गाँव / ढाणी')
    .setChoiceValues(['राजपुरा']).showOtherOption(true).setRequired(true);

  form.addMultipleChoiceItem().setTitle('समस्या का प्रकार')
    .setChoiceValues(['पानी','सड़क','बिजली','नाली/सफाई','पेंशन','राशन','आवास','स्वास्थ्य','शिक्षा','अन्य'])
    .setRequired(true);

  form.addParagraphTextItem().setTitle('समस्या का विवरण')
    .setHelpText('कहाँ, कब से और क्या समस्या है – थोड़ा विस्तार से लिखें').setRequired(true);

  form.addSectionHeaderItem().setTitle('फोटो (वैकल्पिक)')
    .setHelpText('फोटो भेजनी हो तो WhatsApp करें: 90241 36786 (अपना नाम और वार्ड साथ लिखें)');

  // Link responses to the EXISTING sheet (Google adds a new "Form Responses 1" tab; existing tabs untouched)
  form.setDestination(FormApp.DestinationType.SPREADSHEET, SHEET_ID);

  // Ward entry ID via a pre-filled URL
  var pre = form.createResponse().withItemResponse(ward.createResponse('वार्ड 1')).toPrefilledUrl();
  var m = pre.match(/entry\.\d+/);

  var out = 'EDIT_URL: ' + form.getEditUrl() + '\n' +
            'FORM_URL: ' + form.getPublishedUrl() + '\n' +
            'WARD_ENTRY: ' + (m ? m[0] : '(not found)') + '\n' +
            'LINKED_SHEET: ' + form.getDestinationId();
  Logger.log(out);
  return out;
}
