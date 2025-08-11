const { app } = require('@azure/functions');
const dashboardHandler = require('./DashboardFunction/dashboardHandler');
const leadsHandler = require('./LeadsFunction/leadsHandler');
const historyHandler = require('./HistoryFunction/historyHandler');
const botConfigurationHandler = require('./BotConfigurationFunction/botConfigurationHandler');
const userHandler = require('./UserFunction/userHandler');
const KnowledgeBaseHandler = require('./KnowledgeBaseFunction/KnowledgeBaseHandler'); // Adjust path as needed
const widgetScriptHandler = require('./WidgetScriptFunction/widgetScriptHandler'); // Adjust path if needed
const authMiddleware = require('../common/middleware/auth-middleware'); // Example middleware
const CommonMethod = require('../common/utills/common-method');
const StorageServices = require('../common/services/storage-service');
const sitemapProcessorHandler = require('./SitemapProcessorFunction/index');
const ingestionJobProcessHandler = require('../functions/IngestionJobProcessFunction/index')
const runBackgroundIngestion = require('../common/utills/bakgroundIngestionJobKnoeledgebaseAzure');
const runBackgroundKnowledgeBaseRefresh = require('../common/utills/backgroundTaskKnowledgeBaseRefresh');
const websiteQueueHandler = require('./BackgroundKnowledgeBaseRefreshFunction/wesite-queue-handler');
const sitemapQueueHandler = require('./BackgroundKnowledgeBaseRefreshFunction/sitemap-queue-handler');
const ErrorSendEmail = require('../common/services/error-send-email');


    function chainMiddleware(middlewares, handler) {
        return middlewares.reduceRight( 
            (next, mw) => (req, ctx) => mw(req, ctx, next),
            handler
        );
    }

   function withErrorEmail(handler) {
        return async (request, context) => {
            try {
                // Just return the handler's result (success case)
                return await handler(request, context);
            } catch (error) {
                context.log('Unhandled error:', error);
                if (error.isCustom === true) {
                    return {
                        status: error.status || 500,
                        body: JSON.stringify(CommonMethod.responseGenerator(
                            error.status || 500,
                            error.message,
                            error.messageKey || ''
                        ))
                    };
                } else {
                    await ErrorSendEmail.sendEmailToDev(error, request, context);
                    return {
                        status: 500,
                        body: JSON.stringify(CommonMethod.responseGenerator(500, 'Internal Server Error')),
                    };
                }
            }
        };
    }

    app.http('dashboard', {
        route: 'dashboard/{*restOfPath}',   
        methods: ['GET', 'POST'],
        authLevel: 'anonymous',
        handler: withErrorEmail(async (request, context) => {
            context.log('--- Dashboard Handler Invoked ---');
            context.log(`Request URL: ${request.url}`);

            const FILE_NAMES = CommonMethod.getFileNameForLog();
            const logFileName = FILE_NAMES['DASHBOARD_FILE'];
            let logStr = "\n *********************************************************************";
            const now = new Date();
            const timestamp = now.toISOString();
            const datePart = timestamp.slice(0, 10);
            const hourPart = now.getUTCHours().toString().padStart(2, '0');
            const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
            const secondPart = now.getUTCSeconds().toString().padStart(2, '0');
            logStr += `\n ${datePart} ${hourPart}:${minutePart}:${secondPart}  `;

            const method = request.method;
            const url = request.url;
            const params = JSON.stringify(request.params || {});
            const query = JSON.stringify(request.query || {});
            let body = { ...request.body };
            if (body && body.password) {
                delete body.password;
            }
            body = JSON.stringify(body);
            const headers = JSON.stringify(request.headers);

            const requestDetails = `Request Details:
            Method: ${method}
            URL: ${url}
            Headers: ${headers}
            Params: ${params}
            Query: ${query}
            Body: ${body}`;

            await CommonMethod.writeNewLog(`${logStr}\n${requestDetails}`, logFileName);

            // Call the dashboard handler
            return await dashboardHandler(request, context);
        })
    });

    app.http('leads', {
        route: 'leads/{*restOfPath}',
        methods: ['GET', 'POST', 'DELETE'],
        authLevel: 'anonymous',
        handler: withErrorEmail(async (request, context) => {
            context.log('--- Leads Handler Invoked ---');
            context.log(`Request URL: ${request.url}`);

            const FILE_NAMES = CommonMethod.getFileNameForLog();
            const logFileName = FILE_NAMES['LEAD_FILE'];
            let logStr = "\n *********************************************************************";
            const now = new Date();
            const timestamp = now.toISOString();
            const datePart = timestamp.slice(0, 10);
            const hourPart = now.getUTCHours().toString().padStart(2, '0');
            const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
            const secondPart = now.getUTCSeconds().toString().padStart(2, '0');
            logStr += `\n ${datePart} ${hourPart}:${minutePart}:${secondPart}  `;

            const method = request.method;
            const url = request.url;
            const params = JSON.stringify(request.params || {});
            const query = JSON.stringify(request.query || {});
            let body = { ...request.body };
            if (body && body.password) {
                delete body.password;
            }
            body = JSON.stringify(body);
            const headers = JSON.stringify(request.headers);

            const requestDetails = `Request Details:
            Method: ${method}
            URL: ${url}
            Headers: ${headers}
            Params: ${params}
            Query: ${query}
            Body: ${body}`;

            await CommonMethod.writeNewLog(`${logStr}\n${requestDetails}`, logFileName);

            // Call the leads handler
            return await leadsHandler(request, context);
        })
    });

    app.http('history', {
        route: 'history/{*restOfPath}',
        methods: ['GET', 'POST', 'DELETE'],
        authLevel: 'anonymous',
        handler: withErrorEmail(async (request, context) => {
            context.log('--- History Handler Invoked ---');
            context.log(`Request URL: ${request.url}`);

            const FILE_NAMES = CommonMethod.getFileNameForLog();
            const logFileName = FILE_NAMES['HISTORY_FILE'];
            let logStr = "\n *********************************************************************";
            const now = new Date();
            const timestamp = now.toISOString();
            const datePart = timestamp.slice(0, 10);
            const hourPart = now.getUTCHours().toString().padStart(2, '0');
            const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
            const secondPart = now.getUTCSeconds().toString().padStart(2, '0');
            logStr += `\n ${datePart} ${hourPart}:${minutePart}:${secondPart}  `;

            const method = request.method;
            const url = request.url;
            const params = JSON.stringify(request.params || {});
            const query = JSON.stringify(request.query || {});
            let body = { ...request.body };
            if (body && body.password) {
                delete body.password;
            }
            body = JSON.stringify(body);
            const headers = JSON.stringify(request.headers);

            const requestDetails = `Request Details:
            Method: ${method}
            URL: ${url}
            Headers: ${headers}
            Params: ${params}
            Query: ${query}
            Body: ${body}`;

            await CommonMethod.writeNewLog(`${logStr}\n${requestDetails}`, logFileName);

            // Call the history handler
            return await historyHandler(request, context);
        })
    });

    app.http('bot-configuration', {
        route: 'bot-configuration/{*restOfPath}',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
        authLevel: 'anonymous',
        handler: withErrorEmail(async (request, context) => {
            context.log('--- Bot Configuration Handler Invoked ---');
            context.log(`Request URL: ${request.url}`);

            const FILE_NAMES = CommonMethod.getFileNameForLog();
            const logFileName = FILE_NAMES['BOT_FILE'];
            let logStr = "\n *********************************************************************";
            const now = new Date();
            const timestamp = now.toISOString();
            const datePart = timestamp.slice(0, 10);
            const hourPart = now.getUTCHours().toString().padStart(2, '0');
            const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
            const secondPart = now.getUTCSeconds().toString().padStart(2, '0');
            logStr += `\n ${datePart} ${hourPart}:${minutePart}:${secondPart}  `;

            const method = request.method;
            const url = request.url;
            const params = JSON.stringify(request.params || {});
            const query = JSON.stringify(request.query || {});
            let body = { ...request.body };
            if (body && body.password) {
                delete body.password;
            }
            body = JSON.stringify(body);
            const headers = JSON.stringify(request.headers);

            const requestDetails = `Request Details:
            Method: ${method}
            URL: ${url}
            Headers: ${headers}
            Params: ${params}
            Query: ${query}
            Body: ${body}`;

            await CommonMethod.writeNewLog(`${logStr}\n${requestDetails}`, logFileName);

            // Call the bot configuration handler
            return await botConfigurationHandler(request, context);
        })
    });

    app.http('user', {
        route: 'user/{*restOfPath}',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
        authLevel: 'anonymous',
        handler: withErrorEmail(async (request, context) => {
            context.log('--- User Handler Invoked ---');
            context.log(`Request URL: ${request.url}`);

            const FILE_NAMES = CommonMethod.getFileNameForLog();
            const logFileName = FILE_NAMES['USER_FILE'];
            let logStr = "\n *********************************************************************";
            const now = new Date();
            const timestamp = now.toISOString();
            const datePart = timestamp.slice(0, 10);
            const hourPart = now.getUTCHours().toString().padStart(2, '0');
            const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
            const secondPart = now.getUTCSeconds().toString().padStart(2, '0');
            logStr += `\n ${datePart} ${hourPart}:${minutePart}:${secondPart}  `;

            const method = request.method;
            const url = request.url;
            const params = JSON.stringify(request.params || {});
            const query = JSON.stringify(request.query || {});
            let body = { ...request.body };
            if (body && body.password) {
                delete body.password;
            }
            body = JSON.stringify(body);
            const headers = JSON.stringify(request.headers);

            const requestDetails = `Request Details:
            Method: ${method}
            URL: ${url}
            Headers: ${headers}
            Params: ${params}
            Query: ${query}
            Body: ${body}`;

            await CommonMethod.writeNewLog(`${logStr}\n${requestDetails}`, logFileName);

            // Call the user handler
            return await userHandler(request, context);
        })
    });

    app.http('knowledge-base', {
        route: 'knowledge-base/{*restOfPath}',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
        authLevel: 'anonymous',
        handler: withErrorEmail(async (request, context) => {
            context.log('--- Knowledge Base Handler Invoked ---');
            context.log(`Request URL: ${request.url}`);

            const FILE_NAMES = CommonMethod.getFileNameForLog();
            const logFileName = FILE_NAMES['STORAGE_FILE'];
            let logStr = "\n *********************************************************************";
            const now = new Date();
            const timestamp = now.toISOString();
            const datePart = timestamp.slice(0, 10);
            const hourPart = now.getUTCHours().toString().padStart(2, '0');
            const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
            const secondPart = now.getUTCSeconds().toString().padStart(2, '0');
            logStr += `\n ${datePart} ${hourPart}:${minutePart}:${secondPart}  `;

            const method = request.method;
            const url = request.url;
            const params = JSON.stringify(request.params || {});
            const query = JSON.stringify(request.query || {});
            let body = { ...request.body };
            if (body && body.password) {
                delete body.password;
            }
            body = JSON.stringify(body);
            const headers = JSON.stringify(request.headers);

            const requestDetails = `Request Details:\nMethod: ${method}\nURL: ${url}\nHeaders: ${headers}\nParams: ${params}\nQuery: ${query}\nBody: ${body}`;

            await CommonMethod.writeNewLog(`${logStr}\n${requestDetails}`, logFileName);

            // Call the uploadRoutes handler
            return await KnowledgeBaseHandler(request, context);
        })
    });


    app.http('widgetscript', {
        route: 'widgetscript/{*restOfPath}',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
        authLevel: 'anonymous',
        handler: withErrorEmail(async (request, context) => {
            context.log('--- Widget Script Handler Invoked ---');
            context.log(`Request URL: ${request.url}`);
    
            const FILE_NAMES = CommonMethod.getFileNameForLog();
            const logFileName = FILE_NAMES['WIDGET_SCRIPT_FILE'];
            let logStr = "\n *********************************************************************";
            const now = new Date();
            const timestamp = now.toISOString();
            const datePart = timestamp.slice(0, 10);
            const hourPart = now.getUTCHours().toString().padStart(2, '0');
            const minutePart = now.getUTCMinutes().toString().padStart(2, '0');
            const secondPart = now.getUTCSeconds().toString().padStart(2, '0');
            logStr += `\n ${datePart} ${hourPart}:${minutePart}:${secondPart}  `;

            const method = request.method;
            const url = request.url;
            const params = JSON.stringify(request.params || {});
            const query = JSON.stringify(request.query || {});
            let body = { ...request.body };
            if (body && body.password) {
                delete body.password;
            }
            body = JSON.stringify(body);
            const headers = JSON.stringify(request.headers);

            const requestDetails = `Request Details:\nMethod: ${method}\nURL: ${url}\nHeaders: ${headers}\nParams: ${params}\nQuery: ${query}\nBody: ${body}`;

            await CommonMethod.writeNewLog(`${logStr}\n${requestDetails}`, logFileName);

            // Call the widget script routes handler
            return await widgetScriptHandler(request, context);
        })
    });

    app.serviceBusQueue('SitemapProcessorFunction', {
    queueName: 'dev-sqs',
    connection: 'AZURE_SERVICE_BUS_CONNECTION_STRING',
    handler: sitemapProcessorHandler
    });


    app.timer('runBackgroundIngestion', {
        schedule: '*/5 * * * *',
        handler: async (timer, context) => {
            const uniqueId = Date.now();
            context.log('Starting background ingestion job...');
            await runBackgroundIngestion(uniqueId, context);
            context.log('Background ingestion job finished.');
        } 
    });

    app.serviceBusQueue('ingestionQueue', {
        queueName: 'dev-injestionJob-sqs',
        connection: 'AZURE_SERVICE_BUS_CONNECTION_STRING',
        handler: ingestionJobProcessHandler

    });

    app.timer('runBackgroundKnowledgeBaseRefresh', {
        schedule: '*/5 * * * *',
        handler: async (timer, context) => {
            const uniqueId = Date.now();
            context.log('Starting background knowledge base refresh job...');
            await runBackgroundKnowledgeBaseRefresh(uniqueId, context);
            context.log('Background knowledge base refresh job finished.');
        }
    });


    app.serviceBusQueue('websiteRefreshQueue', {
        queueName: 'dev-website-sqs',
        connection: 'AZURE_SERVICE_BUS_CONNECTION_STRING',
        handler: websiteQueueHandler
    });

    app.serviceBusQueue('sitemapRefreshQueue', {
        queueName: 'dev-sitemap-sqs',
        connection: 'AZURE_SERVICE_BUS_CONNECTION_STRING',
        handler: sitemapQueueHandler
    });



module.exports.sitemapProcessorHandler = sitemapProcessorHandler;
module.exports.ingestionJobProcessHandler = ingestionJobProcessHandler;
module.exports.websiteQueueHandler = websiteQueueHandler;
module.exports.sitemapQueueHandler = sitemapQueueHandler;
