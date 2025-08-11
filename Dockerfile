# Use the official Azure Functions Node.js image
FROM mcr.microsoft.com/azure-functions/node:4-node18

# Install system dependencies for Playwright
RUN apt-get update && \
    apt-get install -y wget gnupg2 && \
    rm -rf /var/lib/apt/lists/*

# Install Playwright and its browsers
RUN npm install -g playwright && \
    npx playwright install --with-deps

# Copy your function app code
COPY . /home/site/wwwroot

# Set working directory
WORKDIR /home/site/wwwroot