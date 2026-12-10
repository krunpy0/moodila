# Multi-stage Dockerfile for Moodila backend API
FROM golang:1.25-alpine AS builder

WORKDIR /app

RUN apk add --no-cache ca-certificates git

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-w -s" -o /moodila-api ./cmd/api && \
    CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-w -s" -o /moodila-wanproxy ./cmd/wanproxy

FROM alpine:3.21

WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata postgresql-client

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /moodila-api /app/moodila-api
COPY --from=builder /moodila-wanproxy /app/moodila-wanproxy

USER appuser

EXPOSE 8080

ENV PORT=8080

ENTRYPOINT ["/app/moodila-api"]
