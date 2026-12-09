import { z } from 'zod'

// Regra de senha do dono (08/12): mínimo 6 caracteres e pelo menos 1 caractere especial.
// Mesmo schema no navegador (formulários) e no servidor (rotas /api/v1/auth/*).
// O Auth também barra senha com menos de 6 (GOTRUE_PASSWORD_MIN_LENGTH).

export const SENHA_MIN = 6
/** O Auth guarda a senha com bcrypt, que só usa os primeiros 72 bytes. */
export const SENHA_MAX_BYTES = 72
export const REGRA_SENHA =
  'Mínimo de 6 caracteres, com pelo menos 1 caractere especial (ex.: ! @ # $ %).'

/** Caractere especial = qualquer um que não seja letra, número ou espaço. */
export const temEspecial = (s: string) => /[^\p{L}\p{N}\s]/u.test(s)

export const senhaNova = z
  .string()
  .min(SENHA_MIN, `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`)
  .refine(
    (s) => new TextEncoder().encode(s).length <= SENHA_MAX_BYTES,
    'A senha está longa demais (máximo de 72 caracteres).',
  )
  .refine(temEspecial, 'A senha precisa ter pelo menos 1 caractere especial (ex.: ! @ # $ %).')

const confirmacao = z.string().max(200)
const senhaAtual = z.string().min(1, 'Informe a senha atual.').max(200)
const token = z.string().trim().min(1, 'Link incompleto.').max(500)

const MSG_CONFERE = 'As duas senhas não são iguais.'

function conferir<S extends z.ZodType<{ senha: string; confirmacao: string }>>(schema: S) {
  return schema.refine((v) => v.senha === v.confirmacao, {
    path: ['confirmacao'],
    message: MSG_CONFERE,
  })
}

/** Formulário de /redefinir-senha (o token vem da URL). */
export const formNovaSenha = conferir(z.object({ senha: senhaNova, confirmacao }))

/** Corpo de POST /auth/redefinir-senha. */
export const corpoRedefinirSenha = conferir(
  z.strictObject({ token, senha: senhaNova, confirmacao }),
)

/** Formulário de Configurações > Segurança. */
export const formTrocarSenha = conferir(z.object({ senhaAtual, senha: senhaNova, confirmacao }))

/** Corpo de POST /auth/trocar-senha. */
export const corpoTrocarSenha = conferir(
  z.strictObject({ senhaAtual, senha: senhaNova, confirmacao }),
)

/** E-mail de /esqueci-senha (sem espaços, minúsculo). */
export const emailAcesso = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Informe um e-mail válido.').max(200, 'E-mail longo demais.'))
