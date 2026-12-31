const secretFiles = /(^|\/)(\.env(\.[^/]*)?|\.envrc|\.npmrc|\.pypirc|\.netrc|id_(rsa|dsa|ecdsa|ed25519)[^/]*|[^/]*\.(pem|key|p12|pfx|keystore|jks))$/i;
const templates = /\.(example|sample|template|tpl)$/i;

export const isSecretFile = (file: string) => secretFiles.test(file) && !templates.test(file);
