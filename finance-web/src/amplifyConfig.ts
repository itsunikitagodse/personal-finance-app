import { Amplify } from "aws-amplify";

export const configureAmplify = () => {
  const poolId = import.meta.env.VITE_USER_POOL_ID;
  const clientId = import.meta.env.VITE_USER_POOL_CLIENT_ID;
  const region = import.meta.env.VITE_AWS_REGION || "us-east-1";

  if (!poolId || !clientId) {
    console.error("❌ Missing Cognito environment variables!");
    return;
  }

  console.log("✅ Amplify configured with Cognito");
  console.log({ poolId, clientId, region });

  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: poolId,
        userPoolClientId: clientId,
        loginWith: {
          email: true,
        },
        signUpVerificationMethod: "code",
        region,
      },
    },
  });
};
