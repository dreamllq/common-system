import { defineConfig } from '@hey-api/openapi-ts';

export default defineConfig({
  input: process.env.OPENAPI_INPUT || 'http://127.0.0.1:3000/swagger-json',
  output: 'src/services/api',
  plugins: [
    {
      name: '@hey-api/typescript',
      enums: 'typescript'
    },
    {
      name: '@hey-api/sdk',
      client: '@hey-api/client-axios',
      operations: {
        strategy: 'byTags',
        nesting: 'operationId',
        methods: 'static',
        containerName: { name: '{{name}}Service', casing: 'PascalCase' },
        methodName: { casing: 'preserve' }
      },
      paramsStructure: 'grouped'
    },
    {
      name: '@hey-api/schemas',
      type: 'json'
    }
  ]
});
