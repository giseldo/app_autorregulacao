-- Provedor "OpenAI compatível": Base URL configurável.
--
-- O app já fala o protocolo de chat/completions do OpenAI com todo mundo;
-- para provedores genéricos (self-hosted, vLLM, LM Studio, gateways
-- corporativos...) falta só informar ONDE chamar. A coluna guarda a URL
-- completa do endpoint (ex.: http://localhost:11434/v1/chat/completions).
-- Nos outros provedores ela fica nula e vale a URL fixa do catálogo.

alter table public.llm_settings add column if not exists base_url text;
alter table public.user_llm_settings add column if not exists base_url text;
