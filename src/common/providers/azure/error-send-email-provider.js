const nodemailer = require("nodemailer");
const CommonMethod = require("../../utills/common-method");
const SendEmailProviderInterface = require("../../interfaces/error-send-email.js");

class SendEmailProvider extends SendEmailProviderInterface {
  constructor(AZURE_CREDENTIALS) {
    super();
    this.CREDENTIALS = AZURE_CREDENTIALS;
    this.transporter = nodemailer.createTransport({
      host: this.CREDENTIALS.SMTPHOST,
      port: this.CREDENTIALS.SMTPPORT,
      secure: false,
      auth: {
        user: this.CREDENTIALS.SMTPUSER,
        pass: this.CREDENTIALS.SMTPPASS,
      },
      tls: {
        rejectUnauthorized: false,
      },
    });
  }

  // Azure Functions compatible: context for logging
  async sendEmailToDev(error, request, context) {

    context.log("i ma called from provider");

    let uniqueId = Date.now();
    let logFileName = CommonMethod.getFileNameForLog()?.ERROR_EMAIL_FILE;
    await CommonMethod.writeNewLog(
      `  ${uniqueId} - start the sendEmailToDev`,
      logFileName,
      context
    );
    let mailOptions = {};
    let response = {};
    try {
      mailOptions = {
        from: this.CREDENTIALS?.SMTPUSER,
        to: this.CREDENTIALS?.['ERROR-DEV-EMAIL'],
        subject: 'A server error has occurred in the web app.',
        html: `
    <div style="font-family: Arial, sans-serif; color: #222;">
      <p>Hi Team,</p>
      <p>A server error has occurred in the web app.</p>
      <h3>Details:</h3>
      <table style="border-collapse: collapse;">
        <tr>
          <td style="padding: 4px 8px; font-weight: bold;">Error Code/Type:</td>
          <td style="padding: 4px 8px;">${error?.status || '500'}</td>
        </tr>
        <tr>
          <td style="padding: 4px 8px; font-weight: bold;">Timestamp:</td>
          <td style="padding: 4px 8px;">${new Date().toUTCString()}</td>
        </tr>
        <tr>
          <td style="padding: 4px 8px; font-weight: bold;">Endpoint:</td>
          <td style="padding: 4px 8px;">${request.originalUrl || request.url || ''}</td>
        </tr>
        <tr>
          <td style="padding: 4px 8px; font-weight: bold;">Error Message:</td>
          <td style="padding: 4px 8px;">${error?.message}</td>
        </tr>
      </table>
      <br>
      <p>Regards,</p>
    </div>
  `,
      };
      response = await this.transporter.sendMail(mailOptions);
      await CommonMethod.writeNewLog(
        `  ${uniqueId} - Email sent successfully to dev team`,
        logFileName,
        context
      );
      return response;
    } catch (err) {
      await CommonMethod.writeNewLog(
        `  ${uniqueId} - Error sending email: ${err.message}`,
        logFileName,
        context
      );
      throw err;
    } finally {
      mailOptions = null;
      response = null;
      logFileName = null;
      uniqueId = null;
    }
  }

  async sendEmailToDevForKnowledgeBaseTraningStatus(data, uniqueId, context) {
    let logFileName = CommonMethod.getFileNameForLog()?.ERROR_EMAIL_FILE;
    await CommonMethod.writeNewLog(
      `  ${uniqueId} - start the sendEmailToDevForKnowledgeBaseTraningStatus`,
      logFileName,
      context
    );
    try {
      const mailOptions = {
        from: this.CREDENTIALS?.SMTPUSER,
        to: this.CREDENTIALS?.['ERROR-DEV-EMAIL'],
        subject: "Knowledge base Ingestion update.",
        html: `
          <div style="font-family: Arial, sans-serif; color: #222;">
            <p>Hi Team,</p>
            <p>Knowledge base ingestion update.</p>
            <h3>Details:</h3>
            <table style="border-collapse: collapse;">
              <tr>
                <td style="padding: 4px 8px; font-weight: bold;">Status:</td>
                <td style="padding: 4px 8px;">${data?.status}</td>
              </tr>
               <tr>
                <td style="padding: 4px 8px; font-weight: bold;">Ingestion Job Id:</td>
                <td style="padding: 4px 8px;">${data?.ingestionJobId}</td>
              </tr>
                <tr>
                <td style="padding: 4px 8px; font-weight: bold;">No of Documents:</td>
                <td style="padding: 4px 8px;">${data.noOfDocuments}</td>
              </tr>
              <tr>
                <td style="padding: 4px 8px; font-weight: bold;">Statistics:</td>
                <td style="padding: 4px 8px;">${data.statistics}</td>
              </tr>
              <tr>
                <td style="padding: 4px 8px; font-weight: bold;">Timestamp:</td>
                <td style="padding: 4px 8px;">${new Date().toUTCString()}</td>
              </tr>
            </table>
            <br>
            <p>Regards,</p>
          </div>
  `,
      };
      const response = await this.transporter.sendMail(mailOptions);
      await CommonMethod.writeNewLog(
        `  ${uniqueId} - Email sent successfully to dev team`,
        logFileName,
        context
      );
      return response;
    } catch (err) {
      await CommonMethod.writeNewLog(
        `  ${uniqueId} - Error sending email: ${err.message}`,
        logFileName,
        context
      );
      throw err;
    }
  }
}

module.exports = SendEmailProvider;
