# ── Stage 1: deps ─────────────────────────────────────────────────────────────
FROM node:20-slim AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# ── Stage 2: production image ──────────────────────────────────────────────────
FROM node:20-slim AS runner
WORKDIR /app

# Install gcc + build tools for compiling submitted C code
RUN apt-get update && \
    apt-get install -y --no-install-recommends gcc libc6-dev && \
    rm -rf /var/lib/apt/lists/*

# Create non-root user for security
RUN groupadd --system appgroup && useradd --system --gid appgroup appuser

# Copy production node_modules from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy source code
COPY . .

# Create temp dir for C compilation and set ownership
RUN mkdir -p /app/temp && chown -R appuser:appgroup /app/temp

# Switch to non-root user
USER appuser

EXPOSE 3001

ENV NODE_ENV=production

CMD ["node", "src/index.js"]
