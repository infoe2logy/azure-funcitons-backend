const UserService = require('../services/user-service');
const CommonMethod = require('../utills/common-method');

module.exports = {
  // Register User
  async registerUser(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting registerUser`, logFileName);
      let userData = {
        firstName: await CommonMethod.decryptData(body.firstName),
        lastName: await CommonMethod.decryptData(body.lastName),
        email: await CommonMethod.decryptData(body.email),
        roleId: await CommonMethod.decryptData(body.roleId),
        parentId: await CommonMethod.decryptData(body.parentId),
        isAdmin: body.isAdmin,
        botId: await CommonMethod.decryptData(body.botId)
      };
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify(userData)}`, logFileName);
      const data = await UserService.registerUser(userData, true, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - User registered successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, data))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in registerUser: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Validate Register User OTP
  async validateRegisterUserOtp(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting validateRegisterUserOtp`, logFileName);
      let userData = body;
      let decryptBody = {
        email: await CommonMethod.decryptData(body.email),
        otp: await CommonMethod.decryptData(body.otp)
      };
      if (body?.isCustomer) {
        decryptBody.isCustomer = body.isCustomer;
      }
      userData = decryptBody;
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify(userData)}`, logFileName);
      const data = await UserService.validateRegisterUserOtp(userData, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - User OTP validated successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'User register successfully.'))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in validateRegisterUserOtp: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Login User
  async loginUser(body, context) {

    context.log("Step-1");

    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {

        // const body = await request.json();
        // context.log('Parsed request body:', body);

      await CommonMethod.writeNewLog(`${uniqueId} - Starting loginUser`, logFileName);
      let decryptBody = {
        email: await CommonMethod.decryptData(body.email),
        password: await CommonMethod.decryptData(body.password)
      };
      let userData = decryptBody;
      let queryData = { ...userData };
      delete queryData.password;
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify(queryData)}`, logFileName);
      const data = await UserService.loginUser(userData, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - User logged in successfully.`, logFileName);
      let encryptedData = await CommonMethod.encryptData(JSON.stringify(data));
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, '', encryptedData))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in loginUser: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Get Roles
  async getRoles(request, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting getRoles`, logFileName);
      const data = await UserService.getRoles(uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - Retrieved user roles successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, '', data))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in getRoles: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Reset Email OTP Send
  async resetEmailOtpSend(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting resetEmailOtpSend`, logFileName);
      let userData = body;
      userData = {
        email: await CommonMethod.decryptData(userData.email)
      };
      if (body?.isCustomer) {
        userData.isCustomer = body.isCustomer;
      }
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify(userData)}`, logFileName);
      const data = await UserService.resetEmailOtpSend(userData.email, userData, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - ${data}`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, data))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in resetEmailOtpSend: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Reset Password
  async resetPassword(requestBody, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting resetPassword`, logFileName);
      let userData = requestBody;
      let email = await CommonMethod.decryptData(requestBody.email);
      let password = await CommonMethod.decryptData(requestBody.password);
      let body = {
        email: email,
        password: password
      };
      if (requestBody?.isCustomer) {
        body.isCustomer = requestBody.isCustomer;
      }
      userData = body;
      let logBody = { ...userData };
      if (logBody.password) {
        delete logBody.password;
      }
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify(logBody)}`, logFileName);
      const data = await UserService.resetPassword(userData, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - Password reset successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'Password has been reset successfully.'))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in resetPassword: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Get User List
  async getUserList(request, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting getUserList`, logFileName);
      // Extract id from params or restOfPath

      let id;
      if (request.params && request.params.id) {
        id = request.params.id;
      } else if (request.params && request.params.restOfPath) {
        const match = request.params.restOfPath.match(/user-list\/([^\/]+)/);
        id = match ? match[1] : undefined;
      }

      context.log("id for get userlist", id)

      let options = request.query || {};
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify({ id })} and options: ${JSON.stringify(options)}`, logFileName);
      const data = await UserService.getUserList(id, options, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - Retrieved user list successfully.`, logFileName);
      let encryptedData = await CommonMethod.encryptData(JSON.stringify(data.data || []));
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'User List get Successfully.', encryptedData, data?.page || 1, data.size, data?.totalCount || 0, data?.lastEvaluatedKey || null))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in getUserList: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Delete User
  async deleteUser(request, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting deleteUser`, logFileName);
      let userData = request.query || {};
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify(userData)}`, logFileName);
      const data = await UserService.deleteUser(userData, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - User deleted successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'User deleted successfully.'))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in deleteUser: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Edit User
  async editUser(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting editUser`, logFileName);
      let userData = {
        firstName: await CommonMethod.decryptData(body.firstName),
        lastName: await CommonMethod.decryptData(body.lastName),
        email: await CommonMethod.decryptData(body.email),
        roleId: await CommonMethod.decryptData(body.roleId),
        id: await CommonMethod.decryptData(body.id),
        isAdmin: body.isAdmin,
        botId: await CommonMethod.decryptData(body.botId)
      };
      if (body?.isCustomer) {
        userData.isCustomer = body.isCustomer;
      }
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify(userData)}`, logFileName);
      const data = await UserService.editUser(userData, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - User updated successfully.`, logFileName);
      let encryptedData = await CommonMethod.encryptData(JSON.stringify(data));
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'User updated successfully.', encryptedData))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in editUser: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  },

  // Change Password
  async changePassword(body, context) {
    let uniqueId = Date.now();
    const logFileName = CommonMethod.getFileNameForLog()['USER_FILE'];

    context.log('Change Password Body:controller', body);
    try {
      await CommonMethod.writeNewLog(`${uniqueId} - Starting changePassword`, logFileName);
      let userData = body;
      if (userData) {
        userData = {
          id: await CommonMethod.decryptData(userData.id),
          botId: userData.botId ? await CommonMethod.decryptData(userData.botId) : undefined,
          email: userData.email ? await CommonMethod.decryptData(userData.email) : undefined,
          password: await CommonMethod.decryptData(userData.password),
          confirmPassword: await CommonMethod.decryptData(userData.confirmPassword),
          currentPassword: await CommonMethod.decryptData(userData.currentPassword)
        };
      }
      await CommonMethod.writeNewLog(`${uniqueId} - Received userData: ${JSON.stringify(userData)}`, logFileName);
      const data = await UserService.changePassword(userData, uniqueId, context);
      await CommonMethod.writeNewLog(`${uniqueId} - User password updated successfully.`, logFileName);
      return {
        status: 200,
        body: JSON.stringify(CommonMethod.responseGenerator(200, 'User password updated successfully.'))
      };
    } catch (error) {
      await CommonMethod.writeNewLog(`${uniqueId} - ❌ Error in changePassword: ${error.message}`, logFileName);
      // return {
      //   status: 500,
      //   body: JSON.stringify(CommonMethod.responseGenerator(500, error.message))
      // };
      throw error;
    }
  } 
};
