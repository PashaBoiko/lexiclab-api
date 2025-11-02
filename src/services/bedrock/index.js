import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

class AWSBedrockService {
  constructor(config) {
    this.client = new BedrockRuntimeClient({
      region: config.region,
      credentials: config.accessKeyId && config.secretAccessKey ? {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      } : undefined,
    });
    this.modelId = "anthropic.claude-3-haiku-20240307-v1:0";
  }

  async generateSentences(words) {
    if (!words.length) {
      return [];
    }

    const prompt = `Create one simple English sentence for each word. Return the result as a JSON array.
Words: [${words.map(word => `"${word}"`).join(", ")}]

Please respond only with a JSON array of strings, where each string is a simple sentence using the corresponding word from the input array.`;

    try {
      const command = new InvokeModelCommand({
        modelId: this.modelId,
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 1000,
          messages: [
            {
              role: "user",
              content: prompt,
            },
          ],
        }),
      });

      const response = await this.client.send(command);
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));

      if (responseBody.content && responseBody.content[0] && responseBody.content[0].text) {
        const sentences = JSON.parse(responseBody.content[0].text);
        return Array.isArray(sentences) ? sentences : [];
      }

      return [];
    } catch (error) {
      console.error("Error generating sentences with AWS Bedrock:", error);
      throw new Error("Failed to generate sentences");
    }
  }
}

// Create singleton instance with configuration from environment variables
const bedrockService = new AWSBedrockService({
  region: process.env.AWS_REGION || "eu-central-1",
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
});

export default bedrockService;
export { AWSBedrockService };