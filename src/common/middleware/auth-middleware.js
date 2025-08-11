const UserService = require('../services/user-service');

module.exports = async (request, context, next) => {
  try {
    let token = request.headers['authorization'] || (request.headers.get && request.headers.get('authorization'));

    let user = await UserService.authUser(request, context, next);
    if (!user) {
      context.log('Unauthorized User');
      return {
        status: 401,
        body: JSON.stringify({ status: 401, message: 'Unauthorized User' })
      };
    }
    context.log('Auth middleware executed');
    return next(request, context);
  } catch (error) {
    context.log('Authentication error:', error);
    return {
      status: 401,
      body: JSON.stringify({ status: 401, message: 'Token invalid' })
    };
  }
};