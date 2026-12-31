if (!process.env.CRM_LICENSE_KEY) {
  console.error('E_LICENSE: CRM_LICENSE_KEY is not set. Request a key from the CRM administrator.');
  process.exit(3);
}
console.log('imported 2');
