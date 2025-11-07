import { CognitoJwtVerifier } from "aws-jwt-verify";
import { SimpleFetcher } from "aws-jwt-verify/https";
import { SimpleJwksCache } from "aws-jwt-verify/jwk";

/**
 * Manager for Amazon CognitoManager operations
 * Implements Singleton pattern to ensure a single database connection instance
 */
class CognitoManager {
  constructor() {
    this.requiredEnvVars = [
      "COGNITO_URL",
      "COGNITO_CLIENT_ID",
      "COGNITO_USER_POOL_ID",
      "COGNITO_LOGIN_REDIRECT_URL",
      "COGNITO_LOGOUT_REDIRECT_URL",
    ];
  }

  validateEnvironmentVariables() {
    const missingVars = this.requiredEnvVars.filter(
      (varName) => !process.env[varName],
    );

    if (missingVars.length > 0) {
      throw new Error(
        `Missing required environment variables: ${missingVars.join(", ")}`,
      );
    }
  }

  /**
   * Returns the singleton instance of CognitoManager manager
   */
  static getInstance() {
    if (!CognitoManager.instance) {
      CognitoManager.instance = new CognitoManager();
    }
    return CognitoManager.instance;
  }

  async exchangeCodeForToken(authCode) {
    try {
      const params = new URLSearchParams();

      params.append("grant_type", "authorization_code");
      params.append("client_id", process.env.COGNITO_CLIENT_ID);

      if (process.env.COGNITO_CLIENT_SECRET) {
        params.append(
          "client_secret",
          process.env.COGNITO_CLIENT_SECRET,
        );
      }
      params.append("code", authCode);
      params.append(
        "redirect_uri",
        process.env.COGNITO_LOGIN_REDIRECT_URL,
      );

      const response = await fetch(`${process.env.COGNITO_URL}/oauth2/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
      });
      return response.json();
    } catch (err) {
      throw err;
    }
  }

  async validateToken(token) {
    const verifier = CognitoJwtVerifier.create(
      {
        userPoolId: process.env.COGNITO_USER_POOL_ID,
        tokenUse: "access",
        clientId: process.env.COGNITO_CLIENT_ID,
      },
      {
        jwksCache: new SimpleJwksCache({
          fetcher: new SimpleFetcher({
            defaultRequestOptions: {
              responseTimeout: 5000,
            },
          }),
        }),
      },
    );

    try {
      const result = await verifier.verify(token);
      return {
        data: result,
        message: "success",
      };
    } catch (err) {
      return {
        data: false,
        message: "The JWT token is invalid",
      };
    }
  }

  async getUserInfo(accessToken) {
    try {
      const response = await fetch(`${process.env.COGNITO_URL}/oauth2/userInfo`, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
        },
      });
      return response.json();
    } catch (err) {
      return {
        error: "Failed to get user info",
      };
    }
  }

  async refreshAccessToken(refreshToken) {
    try {
      const params = new URLSearchParams();

      params.append("grant_type", "refresh_token");
      params.append("client_id", process.env.COGNITO_CLIENT_ID);

      if (process.env.COGNITO_CLIENT_SECRET) {
        params.append("client_secret", process.env.COGNITO_CLIENT_SECRET);
      }

      params.append("refresh_token", refreshToken);

      const response = await fetch(`${process.env.COGNITO_URL}/oauth2/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
      });

      return response.json();
    } catch (err) {
      return {
        error: "Failed to refresh token",
      };
    }
  }
}

export default CognitoManager.getInstance();
