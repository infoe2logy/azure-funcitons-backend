const { SecretClient } = require("@azure/keyvault-secrets");
const { DefaultAzureCredential } = require("@azure/identity");
const fs = require('fs');
const path = require('path');
var CryptoJS = require("crypto-js");
const xml2js = require('xml2js');
const axios = require('axios');




class CommonMethod {
    async getSecretValueCredentialOfAzure(context) {
        const credential = new DefaultAzureCredential();
        const url = process.env.AZURE_KEY_VAULT_URL;
        const client = new SecretClient(url, credential);
        context.log("Using Azure Key Vault URL:", url);

        try {
            const secretsObject = {};
            const secretProperties = client.listPropertiesOfSecrets();
            const secretPromises = [];

            context.log('Retrieving secrets from Azure Key Vault...', secretProperties);

            for await (const secretProperty of secretProperties) {
                secretPromises.push(
                    client.getSecret(secretProperty.name).then(secret => {
                        secretsObject[secretProperty.name] = secret.value;
                    }).catch(err => {
                        console.error(`Error retrieving secret ${secretProperty.name}:`, err);
                    })
                );
            }

            await Promise.all(secretPromises);
            context.log('Retrieved secrets:', secretsObject);
            return secretsObject;

        } catch (error) {
            console.error("Error retrieving secrets:", error);
            throw error;
        }
    }

    responseGenerator(statusCode, message, body, page, size = 0, totalCount = 0, lastEvaluatedKey) {
        const response = {
            status: statusCode,
            message: message,
            result: body
        };
        
        if (page) response.page = page;
        if (size) response.size = size;
        if (totalCount !== undefined && totalCount !== null) response.totalCount = totalCount;
        if (lastEvaluatedKey !== undefined && lastEvaluatedKey !== null) response.lastEvaluatedKey = lastEvaluatedKey;
        return response;
    }

    async logDateTime() {
        const timestamp = new Date().toISOString();
        const now = new Date();
        const datePart = timestamp.slice(0, 10); // "YYYY-MM-DD"
        const hourPart = now.getUTCHours().toString().padStart(2, '0');
        const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
        const secondPart = now.getUTCSeconds().toString().padStart(2, '0');
        return `${datePart} ${hourPart}:${minutePart}:${secondPart}`;
    }

    getFileNameForLog() {
        return {
            BOT_FILE: "bot-file",
            DASHBOARD_FILE: "dashboard-file",
            HISTORY_FILE: "history-file",
            LEAD_FILE: "leads-file",
            STORAGE_FILE: "storage-file",
            USER_FILE: "user-file",
            WIDGET_SCRIPT_FILE: "widget-script-file",
            ERROR_EMAIL_FILE: "error-email-file",
        };
    }

    async writeNewLog(text, currentFileName) {
        const timestamp = new Date().toISOString();
        const now = new Date();
        const datePart = timestamp.slice(0, 10); // "YYYY-MM-DD"
        const hourPart = now.getUTCHours().toString().padStart(2, '0');
        const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
        const secondPart = now.getUTCSeconds().toString().padStart(2, '0');

        const logDir = path.join(__dirname, '../logs');
        // const logDir = path.join('/tmp', 'logs');
        const filename = path.join(logDir, `${datePart}-${hourPart}-${currentFileName}.txt`);
        const logEntry = `\n ${await this.logDateTime()} - ${text} - \n`;

        // Ensure the logs directory exists
        if (!fs.existsSync(logDir)) {
            fs.mkdirSync(logDir, { recursive: true });
        }

        fs.appendFile(filename, logEntry, (err) => {
            if (err) {
                console.error('Failed to write log file:', err);
            }
        });
    }

    parseToISODatePrefix(input) {
      // Match DD/MM/YYYY or MM/DD/YYYY or single digit variants
      let m = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (m) {
        const part1 = parseInt(m[1], 10);
        const part2 = parseInt(m[2], 10);
        const year = m[3];
        // If day > 12, treat as DD/MM/YYYY
        if (part1 > 12) {
          const day = m[1].padStart(2, '0');
          const month = m[2].padStart(2, '0');
          return `${year}-${month}-${day}`;
        }
        // If month > 12, treat as MM/DD/YYYY
        if (part2 > 12) {
          const month = m[1].padStart(2, '0');
          const day = m[2].padStart(2, '0');
          return `${year}-${month}-${day}`;
        }
        // Ambiguous: default to DD/MM/YYYY
        const day = m[1].padStart(2, '0');
        const month = m[2].padStart(2, '0');
        return `${year}-${month}-${day}`;
      }
      return null;
    }

    toISODatePrefix(dateStr) {
      if (!dateStr) return '';
      const parts = dateStr.split('/');
      if (parts.length !== 3) return '';
      const [month, day, year] = parts;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }

    async encryptData(data) {
        // Always convert the data to a string before encrypting
        let SECRET_KEY_ENCRYPTION_DECRYTION = process.env.INFRA_PROVIDER == 'azure'
            ? process.env?.SECRET_KEY_ENCRYPTION_DECRYTION_AZURE
            : process.env?.SECRET_KEY_ENCRYPTION_DECRYTION_AWS;

        // Use JSON.stringify to handle booleans, numbers, objects, etc.
        const dataString = typeof data === 'string' ? data : JSON.stringify(data);

        const ciphertext = await CryptoJS.AES.encrypt(dataString, SECRET_KEY_ENCRYPTION_DECRYTION).toString();
        return ciphertext;
    }

    async  decryptData(ciphertext) {
      let SECRET_KEY_ENCRYPTION_DECRYTION = process.env.INFRA_PROVIDER == 'azure' ? process.env?.SECRET_KEY_ENCRYPTION_DECRYTION_AZURE : process.env?.SECRET_KEY_ENCRYPTION_DECRYTION_AWS; 
       
      const bytes = await CryptoJS.AES.decrypt(ciphertext, SECRET_KEY_ENCRYPTION_DECRYTION);
      const decryptedData =bytes.toString(CryptoJS.enc.Utf8);
      return decryptedData;
    }

    isCompressedFile(urlStr) {
        const compressedFileExtensions = [
        '.zip',
        '.zipx',
        '.7z',
        '.rar',
        '.tar',
        '.tar.gz',
        '.tgz',
        '.tar.bz2',
        '.gz',
        '.bz2',
        '.xz',
        '.lzma'
      ];
        const lowerUrl = urlStr.toLowerCase();
        return compressedFileExtensions.some(ext => lowerUrl.endsWith(ext));
    }

    async base64Encode(input) {
        // Encode the input to Base64
        const base64Encoded = Buffer.from(input, 'utf-8').toString('base64');

        // Replace characters to make the string URL-safe
        const urlSafeBase64 = base64Encoded
        .replace(/=/g, '') // Remove '=' padding (optional for URL-safe encoding)
        .replace(/\//g, '_') // Replace '/' with '_'
        .replace(/\+/g, '-'); // Replace '+' with '-'

        return urlSafeBase64;
    }

     // Function to decode a URL-safe Base64 string
    async base64Decode(encoded) {
        // Replace URL-safe characters back to Base64 characters
        const base64String = encoded
        .replace(/_/g, '/') // Replace '_' with '/'
        .replace(/-/g, '+'); // Replace '-' with '+'

        // Add padding back if necessary
        const paddedBase64String = base64String.padEnd(base64String.length + (4 - (base64String.length % 4)) % 4, '=');

        return Buffer.from(paddedBase64String, 'base64').toString('utf-8');
    }


    async getLinksFromXml(url,logFileName='storage-file', context) {
        try {
            // Fetch the XML from the URL
            const response = await axios.get(url);
            
            // Parse the XML response to JSON using xml2js
            const parser = new xml2js.Parser();
            const result = await parser.parseStringPromise(response.data);
            
            // Extract all links (assuming the XML contains <url> elements)
            // Adjust this to match your XML structure
            
            const urls = result.urlset.url || []; // This might differ based on your XML structure
        
            const links = urls.map(urlObj => urlObj.loc[0]);
            
            return links;
        } catch (error) {

            console.error('Error fetching or parsing XML: ',url, error);
            await this.writeNewLog(`Error fetching or parsing XML: ${url}`,logFileName)
        }
    }

    getCurrentHourUTCDateDayHourMinute() {
        const now = new Date();

        const date = now.toISOString().split('T')[0]; // YYYY-MM-DD of current hour
        const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const day = days[now.getUTCDay()]; // Get current UTC day
        const hour = now.getUTCHours(); // Get current UTC hour
        const minute = 0;  // Set minute to 0, as we're focusing on the start of the current hour
        const month = now.getUTCMonth() + 1; // Get current UTC month (1-12)
        const year = now.getUTCFullYear(); // Get current UTC year
        const utcDate = now.getUTCDate(); // Get current UTC date (1-31)
        console.log(date, day, hour, minute, month, year);
        return { date, day, hour, minute, month, year,onlyDate:utcDate };
    }

    getNextHourlyDateUTCForEveryHour() {
    const now = new Date();
    // Reset minutes, seconds, and milliseconds to 0.
    now.setUTCMinutes(0, 0, 0);
    // Increment the hour by 1.
    now.setUTCHours(now.getUTCHours() + 1);
    return now.toISOString();
    }

}

module.exports = new CommonMethod();