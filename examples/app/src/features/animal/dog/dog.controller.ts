import { OAController, OAInternalServerError, OAQueryMethod } from '../../../../../../lib/index.js';
import { OAGet } from '../../../../../../lib/decorators/routes/get.decorator.js';
import { DogDto } from './dog.dto.js';
import { RbacRequires } from '../../../main.rbac.js';

@RbacRequires(['animal.dog'])
@OAController('/animals/dogs', {
  tags: ['Dogs'],
})
@OAInternalServerError()
export class DogController {

  @RbacRequires(['animal.dog.list'])
  @OAQueryMethod({
    summary: 'List Dogs',
    description: 'Returns a list of dogs.',
    response: [DogDto]
  })
  list() {
    return [];
  }

  @RbacRequires(['animal.dog.get'])
  @OAGet('/:id', {
    summary: 'Get Dog by Id',
    description: 'Returns a dog by its ID.',
    response: DogDto,
  })
  getById() {
    return {};
  }

}