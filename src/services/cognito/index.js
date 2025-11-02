import { AWSBase } from "@/services/aws/aws-base";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import { SimpleFetcher } from "aws-jwt-verify/https";
import { SimpleJwksCache } from "aws-jwt-verify/jwk";

/**
 * Manager for Amazon CognitoManager operations
 * Implements Singleton pattern to ensure a single database connection instance
 */
class CognitoManager {
  private static instance: CognitoManager;
  protected requiredEnvVars = [
    "COGNITO_URL",
    "COGNITO_CLIENT_ID",
    "COGNITO_USER_POOL_ID",
    "COGNITO_LOGIN_REDIRECT_URL",
    "COGNITO_LOGOUT_REDIRECT_URL",
  ];

  private constructor() {
  }

  protected validateEnvironmentVariables(): void {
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
  public static getInstance(): CognitoManager {
    if (!CognitoManager.instance) {
      CognitoManager.instance = new CognitoManager();
    }
    return CognitoManager.instance;
  }

  public async exchangeCodeForToken(authCode: string) {
    try {
      const params = new URLSearchParams();

      params.append("grant_type", "authorization_code");
      params.append("client_id", process.env.COGNITO_CLIENT_ID as string);

      if (process.env.COGNITO_CLIENT_SECRET) {
        params.append(
          "client_secret",
          process.env.COGNITO_CLIENT_SECRET as string,
      );
      }
      params.append("code", authCode);
      params.append(
        "redirect_uri",
        process.env.COGNITO_LOGIN_REDIRECT_URL as string,
    );

      const response = await fetch(`${process.env.COGNITO_URL}/oauth2/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
      });
      return response.json();
    } catch (err: unknown) {
      return {
        data: false,
        message: "Something goes wrong",
      };
    }
  }

  public async validateToken(token: string) {
    const verifier = CognitoJwtVerifier.create(
      {
        userPoolId: process.env.COGNITO_USER_POOL_ID as string,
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
      // @ts-ignore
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
}

export default CognitoManager.getInstance();
