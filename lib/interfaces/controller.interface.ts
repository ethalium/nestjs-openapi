import type { ControllerOptions } from '@nestjs/common';
import type { IOpenApiRequestOptions } from './request.interface.js';

export interface IOpenApiControllerOptions extends IOpenApiRequestOptions, ControllerOptions {

}