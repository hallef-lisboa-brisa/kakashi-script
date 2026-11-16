import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ENV } from './env.token';
import { Env, envSchema, validarEnv } from './env.schema';

export { ENV };
@Global()
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validate: validarEnv })],
  providers: [
    {
      provide: ENV,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Env =>
        Object.fromEntries(
          Object.keys(envSchema.shape).map((chave) => [chave, config.get(chave)]),
        ) as Env,
    },
  ],
  exports: [ENV],
})
export class AppConfigModule {}
