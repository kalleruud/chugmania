import loc from '@common/locale/locales'
import { isLoginRequest } from '@common/models/auth'
import type { EventReq, EventRes, SocketData } from '@common/models/socket.io'
import { type User, type UserInfo } from '@common/models/user'
import { tryCatch, tryCatchAsync } from '@common/utils/try-catch'
import { isRecord } from '@common/utils/utils'
import jwt, { type JwtPayload } from 'jsonwebtoken'
import type { TypedSocket } from '../server'
import UserManager from './user.manager'

const SECRET: jwt.Secret = (() => {
  const secret = process.env.SECRET
  if (secret) return secret
  if (process.env.NODE_ENV !== 'production') return 'dev'
  throw new Error("Missing environment variable 'SECRET'")
})()

type TokenData = Omit<SocketData, 'token'> & JwtPayload

function isTokenData(data: unknown): data is TokenData {
  if (!isRecord(data)) return false
  return typeof data.userId === 'string'
}

function delay(time: number) {
  return new Promise(resolve => setTimeout(resolve, time))
}

export default class AuthManager {
  // If login is invalid, add a delay.
  private static readonly LOGIN_DELAY = 2_000

  private static readonly JWT_OPTIONS: jwt.SignOptions = {
    algorithm: 'HS512',
    expiresIn: '30DAYS',
  }

  static sign(userId: TokenData['userId']) {
    return jwt.sign({ userId }, SECRET, AuthManager.JWT_OPTIONS)
  }

  private static async verify(token: string | undefined): Promise<TokenData> {
    if (!token) throw new Error(loc.no.error.messages.missing_jwt)
    const { data, error } = tryCatch(jwt.verify(token, SECRET))
    if (error) {
      console.error(new Date().toISOString(), error)
      throw new Error(loc.no.error.messages.invalid_jwt)
    }
    if (!isTokenData(data)) throw new Error(loc.no.error.messages.invalid_jwt)

    const { error: userError } = await tryCatchAsync(
      UserManager.getUserById(data.userId)
    )
    if (userError) throw new Error(loc.no.error.messages.invalid_jwt)

    return data
  }

  static async isPasswordValid(
    expectedHash: User['passwordHash'],
    providedPassword?: string
  ) {
    if (!providedPassword) return false
    return expectedHash.equals(await AuthManager.hash(providedPassword))
  }

  static async hash(s: string): Promise<User['passwordHash']> {
    const encoder = new TextEncoder()
    return Buffer.from(await crypto.subtle.digest('SHA-512', encoder.encode(s)))
  }

  static async checkAuth(
    socket: TypedSocket,
    allowedRoles?: UserInfo['role'][],
    allowDefaultEmail?: boolean
  ): Promise<UserInfo> {
    if (!(typeof socket.handshake.auth.token === 'string')) {
      throw new Error(loc.no.error.messages.missing_jwt)
    }

    const { userId } = await AuthManager.verify(socket.handshake.auth.token)
    const user = await UserManager.getUserById(userId)

    if (user.deletedAt || (allowedRoles && !allowedRoles.includes(user.role))) {
      throw new Error(loc.no.error.messages.insufficient_permissions)
    }

    if (user.email.includes('@chugmania.no') && !allowDefaultEmail) {
      throw new Error(loc.no.error.messages.update_email)
    }

    return UserManager.toUserInfo(user).userInfo
  }

  static async onLogin(
    socket: TypedSocket,
    request: EventReq<'login'>
  ): Promise<EventRes<'login'>> {
    try {
      if (!isLoginRequest(request)) {
        throw new Error(loc.no.error.messages.invalid_request('LoginRequest'))
      }

      const { email, password } = request
      const data = await UserManager.getUser(email)

      const { passwordHash, userInfo } = UserManager.toUserInfo(data)
      const isPasswordValid = await AuthManager.isPasswordValid(
        passwordHash,
        password
      )

      if (!isPasswordValid) {
        throw new Error(loc.no.error.messages.incorrect_password)
      }

      return {
        success: true,
        token: AuthManager.sign(userInfo.id),
        userId: userInfo.id,
      }
    } catch (error) {
      if (!error || typeof error !== 'object' || !('message' in error)) {
        console.error(new Date().toISOString(), socket.id, error)
        throw new Error(loc.no.error.messages.unknown_error, { cause: error })
      }
      await delay(AuthManager.LOGIN_DELAY)
      console.error(new Date().toISOString(), socket.id, error.message)
      throw new Error(loc.no.error.messages.incorrect_login, { cause: error })
    }
  }

  static async refreshToken(
    socket: TypedSocket
  ): Promise<EventRes<'get_user_data'>> {
    const { data: user, error } = await tryCatchAsync(
      AuthManager.checkAuth(socket, undefined, true)
    )
    if (error) {
      socket.data.token = ''
      socket.data.userId = ''
      return {
        success: false,
        message: error.message,
      }
    }
    const token = AuthManager.sign(user.id)
    socket.data.token = token
    socket.data.userId = user.id
    socket.handshake.auth.token = token

    return {
      success: true,
      token,
      userId: user.id,
    }
  }
}
