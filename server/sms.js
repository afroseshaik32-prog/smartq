// Simulated SMS: prints the message in the server terminal.
// To send real SMS later, only this function has to change
// (for example, call Twilio or Fast2SMS here).
function sendSMS(phone, text) {
  console.log(`\n[SMS] To ${phone}: ${text}\n`);
}

module.exports = { sendSMS };