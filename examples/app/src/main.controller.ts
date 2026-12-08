import { OAController, OAGet } from '../../../lib/index.js';
import { RbacRequires } from './main.rbac.js';
import { OAOperation } from '../../../lib/decorators/operation.decorator.js';

@OAController('/')
export class MainController {

  @RbacRequires(['health'])
  @OAOperation({ summary: 'Summary' })
  @OAOperation({ deprecated: true })
  @OAGet('/health', {
    description: 'Returns the current health status of the application.',
    tags: ['Health']
  })
  health() {}

}