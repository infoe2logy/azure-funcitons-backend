const { app } = require('@azure/functions');

app.setup({
    enableHttpStream: true,
    parseFormData: true,  // Add this for form data
    parseJsonBody: true   // Add this for JSON bodies
});
