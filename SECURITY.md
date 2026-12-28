# Security Policy

## Supported Versions

Security updates are provided for the latest version on the `main` branch.

| Version | Supported |
| ------- | --------- |
| `main`  | Yes       |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, report them privately using one of the following methods:

1. **GitHub Private Vulnerability Reporting** (preferred): Open the repository's **Security** tab, click **Report a vulnerability**, and submit the details.
2. **Email**: Send a description of the vulnerability to **aysheshimaderajew600@gmail.com**.

Please include:

- A description of the issue and its potential impact
- Steps to reproduce (proof-of-concept code or curl commands if applicable)
- Affected endpoints, files, or versions

You can expect an initial response within **72 hours**. Once the vulnerability is confirmed, a fix will be prepared and released as quickly as possible, and you will be credited unless you prefer to remain anonymous.

## Scope Notes

- This starter kit uses an in-memory store for demonstration purposes. Production deployments should add persistent storage, authentication, rate limiting, and strict CORS configuration.
- Never commit `.env` files or secrets to the repository.
