const WidgetScriptConfigurationController = require('../../common/controllers/widget-script-controller');
const WidgetScriptConfigurationMiddleware = require('../../common/middleware/widget-script-configuration');
const WidgetAuthMiddleware = require('../../common/middleware/widget-auth-middleware');
const AuthenticationMiddleware = require('../../common/middleware/auth-middleware');

// Helper to run middleware in Azure Functions style
async function runMiddlewares(middlewares, req, ctx) {
    let idx = 0;
    let result;
    const next = async () => {
        if (idx < middlewares.length) {
            const mw = middlewares[idx++];
            result = await mw(req, ctx, next);
            if (result && result.status) {
                // If middleware returns an error object, stop and return it
                return result;
            }
        }
    };
    result = await next();
    return result;
}

module.exports = async (request, context) => {
    const url = request.url;
    const method = request.method;

    // /widgetscript/prechat-details GET
    if (url.includes('/prechat-details') && method === 'GET') {

        // const body = await request.params;
        context.log(`Request URL: ${url}, Method: ${method}`);
        // context.log('Running widget auth middleware for prechat details', request.headers);
        const error = await runMiddlewares([WidgetAuthMiddleware], request, context);
        if (error) return error;
        context.log('Fetching widget script prechat details');
        return await WidgetScriptConfigurationController.getWidgetscriptPrechatDetails(request, context);
    }

    // /widgetscript/prechat-responses POST
    if (url.includes('/prechat-responses') && method === 'POST') {
        const body = await request.json();
        const error = await runMiddlewares([
            WidgetAuthMiddleware,
            async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validateWidgetScriptConfigurationDetails(body, ctx, next)
        ], request, context);
        if (error) return error;
        return await WidgetScriptConfigurationController.savePrechatResponse(body, context);
    }

    // /widgetscript/chat-conversation POST (no file upload)
    if (url.includes('/chat-conversation') && method === 'POST') {
        const formData = await request.formData();
        const body = {};
            for (const [key, value] of formData.entries()) {
                body[key] = value;
            }
            context.log('Chat conversation request body:', body);
        const error = await runMiddlewares([
            WidgetAuthMiddleware,
            async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validateChatDetails(body, ctx, next)
        ], request, context);
        if (error) return error;
        return await WidgetScriptConfigurationController.chatConversation(body, context);
    }

    // /widgetscript/chat-conversation-details/:sessionId/:botId GET
    if (url.includes('/chat-conversation-details') && method === 'GET') {
        context.log("chat conversation details request params");
        context.log("request params", request.params);
            let sessionId, botId;
            if (request.params && request.params.restOfPath) {
                // Match the two IDs after 'chat-conversation-details/'
                const match = request.params.restOfPath.match(/chat-conversation-details\/([^\/]+)\/([^\/]+)/);
                if (match) {
                    sessionId = match[1];
                    botId = match[2];
                }
            }
            const body = { sessionId, botId };        
            const error = await runMiddlewares([    
            WidgetAuthMiddleware,
            async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validateChatConversationDetails(body, ctx, next)
        ], request, context);
        if (error) return error;
        return await WidgetScriptConfigurationController.getChatConversationDetails(body, context);
    }

    // /widgetscript/send-email POST
    if (url.includes('/send-email') && method === 'POST') {
        const body = await request.json();
        const error = await runMiddlewares([WidgetAuthMiddleware], request, context);
        if (error) return error;
        return await WidgetScriptConfigurationController.sendEmail(body, context);
    }

    // /widgetscript/user-login POST
    // if (url.includes('/user-login') && method === 'POST') {
    //     const body = await request.json();
    //     const error = await runMiddlewares([
    //         WidgetAuthMiddleware,
    //         async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validateUserLogin(body, ctx, next)
    //     ], request, context);
    //     if (error) return error;
    //     return await WidgetScriptConfigurationController.userLogin(body, context);
    // }

    // /widgetscript/user-signup POST
    // if (url.includes('/user-signup') && method === 'POST') {
    //     const body = await request.json();
    //     const error = await runMiddlewares([
    //         WidgetAuthMiddleware,
    //         async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validateUserSignup(body, ctx, next)
    //     ], request, context);
    //     if (error) return error;
    //     return await WidgetScriptConfigurationController.userSignup(body, context);
    // }

    // /widgetscript/user-otp-verify POST
    // if (url.includes('/user-otp-verify') && method === 'POST') {
    //     const body = await request.json();
    //     const error = await runMiddlewares([
    //         WidgetAuthMiddleware,
    //         async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validateUserOTPVerify(body, ctx, next)
    //     ], request, context);
    //     if (error) return error;
    //     return await WidgetScriptConfigurationController.userOTPVerify(body, context);
    // }

    // /widgetscript/previous-chat-conversation-toggle POST
    // if (url.includes('/previous-chat-conversation-toggle') && method === 'POST') {
    //     const body = await request.json();
    //     const error = await runMiddlewares([
    //         WidgetAuthMiddleware,
    //         async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validatePreviousChatConversationToggle(body, ctx, next)
    //     ], request, context);
    //     if (error) return error;
    //     return await WidgetScriptConfigurationController.previousChatHideOrShow(body, context);
    // }

    // /widgetscript/resend-email POST
    // if (url.includes('/resend-email') && method === 'POST') {
    //     const body = await request.json();
    //     const error = await runMiddlewares([
    //         WidgetAuthMiddleware,
    //         async (req, ctx, next) => WidgetScriptConfigurationMiddleware.resendEmailOtp(body, ctx, next)
    //     ], request, context);
    //     if (error) return error;
    //     return await WidgetScriptConfigurationController.resendEmailOtp(body, context);
    // }

    // /widgetscript/user-response POST
    if (url.includes('/user-response') && method === 'POST') {
        const body = await request.json();
        const error = await runMiddlewares([
            AuthenticationMiddleware,
            async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validateUserResponse(body, ctx, next)
        ], request, context);
        if (error) return error;
        return await WidgetScriptConfigurationController.userResponse(body, context);
    }

    // /widgetscript/guest-user-details POST
    // if (url.includes('/guest-user-details') && method === 'POST') {
    //     const body = await request.json();
    //     const error = await runMiddlewares([
    //         WidgetAuthMiddleware,
    //         async (req, ctx, next) => WidgetScriptConfigurationMiddleware.validateGuestUserDetails(body, ctx, next)
    //     ], request, context);
    //     if (error) return error;
    //     return await WidgetScriptConfigurationController.updateGuestUserDetails(body, context);
    // }

    // /widgetscript/language-change POST
    // if (url.includes('/language-change') && method === 'POST') {
    //     const body = await request.json();
    //     const error = await runMiddlewares([WidgetAuthMiddleware], request, context);
    //     if (error) return error;
    //     return await WidgetScriptConfigurationController.languageChange(body, context);
    // }

    // Default: route not found
    return {
        status: 404,
        body: { status: 404, message: 'Route not found.', result: null }
    };
};
