# EveryCine · Site e painel administrativo

Site público do EveryCine com apresentação do app Android, planos Normal/Pro e botões para o download oficial. O painel administrativo fica isolado em **`/admin`**, com login e autorização exclusiva para usuários marcados como `admin` no Supabase.

## Rotas e recursos

- `/` — página pública responsiva para apresentar o EveryCine; os CTAs baixam diretamente o APK Android.
- `/admin` — login administrativo, recuperação de senha e painel protegido.
- Painel: busca e filtros de contas, indicadores, convite de usuários, alteração manual de plano e suspensão/reativação.
- Edge Function de convite verifica a sessão e o papel `admin`; a chave `service_role` fica apenas no ambiente seguro do Supabase.
- Políticas RLS limitam cada perfil a seus próprios dados; somente administradores podem consultar toda a base e editar contas.

> **Download:** o APK é baixado diretamente de `https://ota.fsdffv.com/channel-packages/app-3/ec-ows/EC_mob_ec-ows.apk`. Para publicar este novo site em outro domínio, hospede o build e divulgue o domínio da hospedagem. O endereço de download pode ser substituído em `src/App.tsx` se o APK mudar.
>
> **Planos:** Normal e Pro são níveis manuais, sem cobrança recorrente. Para o aplicativo Android aplicar os níveis ou bloquear contas suspensas, ele também precisa consultar e validar o perfil no backend que serve o app. Este site/painel não altera o APK.

## Configurar Supabase e administrador

1. Crie um projeto no [Supabase](https://supabase.com/) e, em **Authentication → URL Configuration**, inclua a URL local e a URL que será usada pelo site (incluindo `/admin` nas Redirect URLs).
2. No **SQL Editor**, execute `supabase/schema.sql`.
3. Em **Authentication → Users**, crie o primeiro usuário que será administrador.
4. Copie o UUID desse usuário e execute no SQL Editor, substituindo o UUID real:

   ```sql
   update public.profiles set role = 'admin' where user_id = 'UUID-REAL-DO-ADMIN';
   ```

   Contas novas recebem o papel `user` e não podem se promover a admin. Se uma conta comum tentar entrar em `/admin`, ela será desconectada.
5. Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` usando **Project Settings → API**. A chave anon/public pode estar no frontend porque o banco é protegido por RLS.
6. Publique a função de convite usando a [Supabase CLI](https://supabase.com/docs/guides/cli):

   ```bash
   supabase login
   supabase link --project-ref SEU_PROJECT_REF
   supabase functions deploy admin-create-user
   ```

   As variáveis `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` são fornecidas no ambiente gerenciado das Edge Functions. **Nunca** coloque a chave `service_role` no `.env` do Vite, navegador ou Git.
7. Configure SMTP em **Authentication → SMTP Settings** para entregar convites e mensagens de recuperação de senha.

## Desenvolvimento local

```bash
npm install
cp .env.example .env
# preencha as variáveis públicas do Supabase no .env
npm run dev
```

Abra `/` para o site e `/admin` para o painel. Para validar a versão de produção, execute `npm run build`.

## Estrutura de contas

A tabela `public.profiles` liga usuários Supabase ao papel (`admin`/`user`), plano (`normal`/`pro`) e status (`active`/`suspended`). Um trigger cria o perfil em `auth.users`. Convites são enviados pela Edge Function `admin-create-user`, que valida o JWT do chamador e confirma `role=admin` antes de usar credenciais privilegiadas no servidor.
