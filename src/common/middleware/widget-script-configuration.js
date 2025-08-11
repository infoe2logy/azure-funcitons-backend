const Joi = require('joi');
const CommonMethod = require('../utills/common-method');

class WidgetScriptConfigurationMiddleware {
    async validateWidgetScriptConfigurationDetails(body, context, next) {
        let schema = Joi.object({
            id: Joi.string().required().messages({ 'any.required': 'Id is required.' }),
            botId: Joi.string().required().messages({ 'any.required': 'botId is required.' }),
            maxTokensOfUser: Joi.number().optional().messages({ 'number.base': 'maxTokens must be a number.' }),
            isPreChat: Joi.boolean().optional().messages({ 'boolean.base': 'isPreChat must be a boolean.' }),
            customText1Question: Joi.string().allow(null, '').optional(),
            customText1Answer: Joi.string().allow(null, '').optional(),
            customText2Question: Joi.string().allow(null, '').optional(),
            customText2Answer: Joi.string().allow(null, '').optional(),
            customText3Question: Joi.string().allow(null, '').optional(),
            customText3Answer: Joi.string().allow(null, '').optional(),
            customText4Question: Joi.string().allow(null, '').optional(),
            customText4Answer: Joi.string().allow(null, '').optional(),
            customText5Question: Joi.string().allow(null, '').optional(),
            customText5Answer: Joi.string().allow(null, '').optional(),
            status: Joi.string().valid('active', 'inactive').optional(),
            recaptchaResponse: Joi.string().allow(null, '').optional(),
            date: Joi.string().optional(),
            endDate: Joi.string().optional(),
            startDate: Joi.string().optional(),
            longestChatDuration: Joi.number().optional(),
            averageChatDuration: Joi.number().optional(),
            querySuccessRate: Joi.number().optional()
        });
        const { error } = schema.validate(body);
        if (error) {
            return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
        }
        if (next) await next();
    }

    async validateChatDetails(body, context, next) {
        let schema = Joi.object({
            id: Joi.string().required().messages({ 'any.required': 'Id is required.' }),
            botId: Joi.string().required().messages({ 'any.required': 'botId is required.' }),
            query: Joi.string().optional(),
            isAudioMode: Joi.boolean().optional(),
            isLoginUser: Joi.boolean().optional(),
        });
        const { error } = schema.validate(body);
        if (error) {
            return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
        }
        if (next) await next();
    }

    async validateChatConversationDetails(body, context, next) {
        let schema = Joi.object({
            sessionId: Joi.string().required().messages({ 'any.required': 'sessionId is required.' }),
            botId: Joi.string().required().messages({ 'any.required': 'botId is required.' }),
        });
        const { error } = schema.validate(body);
        if (error) {
            return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
        }
        if (next) await next();
    }

    async validatePreviousChatConversationToggle(body, context, next) {
        let schema = Joi.object({
            sessionId: Joi.string().required().messages({ 'any.required': 'sessionId is required.' }),
            botId: Joi.string().required().messages({ 'any.required': 'botId is required.' }),
            isChatHide: Joi.boolean().required().messages({ 'any.required': 'isChatHide is required.' }),
        });
        const { error } = schema.validate(body);
        if (error) {
            return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
        }
        if (next) await next();
    }

    async validateUserResponse(body, context, next) {
        let schema = Joi.object({
            sessionId: Joi.string().required().messages({ 'any.required': 'sessionId is required.' }),
            botId: Joi.string().required().messages({ 'any.required': 'botId is required.' }),
            response: Joi.string().required().messages({ 'any.required': 'Response is required.' }),
        });
        const { error } = schema.validate(body);
        if (error) {
            return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
        }
        if (next) await next();
    }

    async validateGuestUserDetails(body, context, next) {
        let schema = Joi.object({
            sessionId: Joi.string().required().messages({ 'any.required': 'sessionId is required.' }),
            botId: Joi.string().required().messages({ 'any.required': 'botId is required.' }),
            name: Joi.string().allow(null, '').optional(),
            email: Joi.string().email().allow(null, '').optional(),
        });
        const { error } = schema.validate(body);
        if (error) {
            return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
        }
        if (next) await next();
    }
}

module.exports = new WidgetScriptConfigurationMiddleware();