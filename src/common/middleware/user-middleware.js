const Joi = require('joi');
const CommonMethod = require('../utills/common-method');



class UserMiddleware {
  async validateRegister(body, context, next) {
    let schema = Joi.object({
      firstName: Joi.string().required().messages({ 'any.required': 'First name is required.' }),
      lastName: Joi.string().required().messages({ 'any.required': 'Last name is required.' }),
      email: Joi.string().email().required().messages({ 'string.email': 'Email must be a valid email.', 'any.required': 'Email is required.' }),
      roleId: Joi.string().required().messages({ 'any.required': 'roleId is required.' }),
      parentId: Joi.string().required().messages({ 'any.required': 'parentId is required.' }),
      isAdmin: Joi.boolean().required().messages({ 'any.required': 'admin field is required' }),
      botId: Joi.string().required().messages({ 'any.required': 'botId is required.' })
    });
    let encryptData = {
      firstName: await CommonMethod.decryptData(body.firstName),
      lastName: await CommonMethod.decryptData(body.lastName),
      email: await CommonMethod.decryptData(body.email),
      roleId: await CommonMethod.decryptData(body.roleId),
      parentId: await CommonMethod.decryptData(body.parentId),
      isAdmin: body.isAdmin,
      botId: await CommonMethod.decryptData(body.botId)
    };
    const { error } = schema.validate(encryptData);
    if (error) {
      return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
    }
    if (next) await next();
  }

  async validateRegisterUserOtp(requestBody, context, next) {
    let schema = Joi.object({
      email: Joi.string().email().required().messages({ 'string.email': 'Email must be a valid email.', 'any.required': 'Email is required.' }),
      otp: Joi.string().length(process.env.INFRA_PROVIDER == 'aws' ? 5 : 6).required().messages({ 'string.length': `OTP must be ${process.env.INFRA_PROVIDER == 'aws' ? 5 : 6} digits long.`, 'any.required': 'OTP is required.' }),
      isCustomer: Joi.boolean().optional()
    });
    let email = await CommonMethod.decryptData(requestBody.email);
    let otp = await CommonMethod.decryptData(requestBody.otp);
    let body = { email, otp };
    if (requestBody?.isCustomer) body.isCustomer = requestBody.isCustomer;
    const { error } = schema.validate(body);
    if (error) {
      return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
    }
    if (next) await next();
  }

  async resetEmailOtpSend(requestBody, context, next) {
    let schema = Joi.object({
      email: Joi.string().email().required().messages({ 'string.email': 'Email must be a valid email.', 'any.required': 'Email is required.' }),
      isCustomer: Joi.boolean().optional()
    });
    let email = await CommonMethod.decryptData(requestBody.email);
    let body = { email };
    if (requestBody?.isCustomer) requestBody.isCustomer = requestBody.isCustomer;
    const { error } = schema.validate(body);
    if (error) {
      return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
    }
    if (next) await next();
  }

  async validateResetPassword(requestBody, context, next) {
    let schema = Joi.object({
      email: Joi.string().email().required().messages({ 'string.email': 'Email must be a valid email.', 'any.required': 'Email is required.' }),
      password: Joi.string().min(8).required().messages({ 'string.min': 'Password must be at least 8 characters long.', 'any.required': 'Password is required.' }),
      isCustomer: Joi.boolean().optional()
    });
    let email = await CommonMethod.decryptData(requestBody.email);
    let password = await CommonMethod.decryptData(requestBody.password);
    let body = { email, password };
    if (requestBody?.isCustomer) body.isCustomer = requestBody.isCustomer;
    const { error } = schema.validate(body);
    if (error) {
      return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
    }
    if (next) await next();
  }

  async  validateLoginDetails(data, context, next) {
    try {

        // Validate required fields exist
        if (!data.email || !data.password) {
            return {
                status: 400,
                body: CommonMethod.responseGenerator(400, 'Email and password are required')
            };
        }

        // Validate schema
        const schema = Joi.object({
            email: Joi.string().email().required().messages({ 
                'string.email': 'Email must be a valid email.', 
                'any.required': 'Email is required.' 
            }),
            password: Joi.string().min(6).required().messages({ 
                'string.min': 'Password must be at least 6 characters long.', 
                'any.required': 'Password is required.' 
            })
        });

        // Decrypt and validate
        const email = await CommonMethod.decryptData(data.email);
        const password = await CommonMethod.decryptData(data.password);
        const decryptedBody = { email, password };

        const { error } = schema.validate(decryptedBody);
        if (error) {
            return { 
                status: 400, 
                body: CommonMethod.responseGenerator(400, error.message) 
            };
        }

        if (next) await next();
    } catch (error) {
        context.log('Error in validateLoginDetails:', error);
        return { 
            status: 500, 
            body: CommonMethod.responseGenerator(500, 'Internal server error') 
        };
    }
  }

  validateUserList(request, context, next) {
    let schema = Joi.object({
      id: Joi.string().required().messages({ 'any.required': 'Id is required.' })
    });
    let idMatch = request.params.restOfPath ? request.params.restOfPath.match(/user-list\/([^\/]+)/) : null;
    let id = idMatch ? idMatch[1] : undefined;
    const { error } = schema.validate({ id });
    if (error) {
      return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
    }
    if (next) next();
  }

  validateDeleteUser(request, context, next) {
    let schema = Joi.object({
      id: Joi.string().required().messages({ 'any.required': 'Id is required.' }),
      botId: Joi.string().required().messages({ 'any.required': 'botId is required.' }),
      isCustomer: Joi.boolean().optional()
    });

    let data = {
      id: request.query.get('id'),
      botId: request.query.get('botId')
    };
    const isCustomer = request.query.get('isCustomer');
    if (isCustomer !== null && isCustomer !== undefined) {
      data.isCustomer = isCustomer === 'true' || isCustomer === true;
    }
    const { error } = schema.validate(data);
    if (error) {
      return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
    }
    if (next) next();
  }

  validateChangePassword(body, context, next) {
    let schema = Joi.object({
      id: Joi.string().required().messages({ 'any.required': 'Id is required.' }),
      botId: Joi.string().optional().messages({ 'any.required': 'botId is required.' }),
      email: Joi.string().optional().messages({ 'string.email': 'Email must be a valid email.', 'any.required': 'Email is required.' }),
      currentPassword: Joi.string().required().messages({ 'any.required': 'password is required.' }),
      password: Joi.string().required().messages({ 'any.required': 'password is required.' }),
      confirmPassword: Joi.string().required().messages({ 'any.required': 'confirmPassword is required.' })
    });
    const { error } = schema.validate(body);
    if (error) {
      return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
    }
    if (next) next();
  }

  async validateEditUser(body, context, next) {
    context.log('Validating Edit User Request:', body);
    let schema = Joi.object({
      firstName: Joi.string().required().messages({ 'any.required': 'First name is required.' }),
      lastName: Joi.string().required().messages({ 'any.required': 'Last name is required.' }),
      email: Joi.string().email().required().messages({ 'string.email': 'Email must be a valid email.', 'any.required': 'Email is required.' }),
      roleId: Joi.string().required().messages({ 'any.required': 'roleId is required.' }),
      id: Joi.string().required().messages({ 'any.required': 'Id is required.' }),
      isAdmin: Joi.boolean().required().messages({ 'any.required': 'admin field is required' }),
      botId: Joi.string().required().messages({ 'any.required': 'botId is required.' }),
      isCustomer: Joi.boolean().optional()
    });
    let encryptData = {
      firstName: await CommonMethod.decryptData(body.firstName),
      lastName: await CommonMethod.decryptData(body.lastName),
      email: await CommonMethod.decryptData(body.email),
      roleId: await CommonMethod.decryptData(body.roleId),
      id: await CommonMethod.decryptData(body.id),
      isAdmin: body.isAdmin,
      botId: await CommonMethod.decryptData(body.botId)
    };
    if (body?.isCustomer) {
      encryptData.isCustomer = body.isCustomer;
    }
    const { error } = schema.validate(encryptData);
    if (error) {
      return { status: 400, body: JSON.stringify(CommonMethod.responseGenerator(400, error.message)) };
    }
    if (next) await next();
  }
}

module.exports = new UserMiddleware();
