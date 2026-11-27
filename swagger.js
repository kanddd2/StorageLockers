import { id } from './schemas/common.js';
import { customer, customerInput } from './schemas/customers.js';
import { lockerType, lockerTypeInput } from './schemas/locker-types.js';
import { locker, lockerInput, lockerStatuses } from './schemas/lockers.js';
import { rental, rentalCreated, rentalInput, rentalStatuses } from './schemas/rentals.js';

const resources = [
  { path: '/locker-types', tag: 'Типы ячеек', model: 'LockerType', input: lockerTypeInput, output: lockerType },
  { path: '/lockers', tag: 'Ячейки', model: 'Locker', input: lockerInput, output: locker },
  { path: '/customers', tag: 'Клиенты', model: 'Customer', input: customerInput, output: customer },
];

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema) => ({ 'application/json': { schema } });
const body = (name) => ({ required: true, content: json(ref(name)) });
const result = (description, schema) => ({ description, content: json(schema) });
const array = (name) => ({ type: 'array', items: ref(name) });
const pathId = { in: 'path', name: 'id', required: true, schema: id };
const queryId = (name) => ({ in: 'query', name, schema: id });
const queryStatus = (values) => ({ in: 'query', name: 'status', schema: { type: 'string', enum: values } });
const listParameters = {
  '/lockers': [queryId('type_id'), queryStatus(lockerStatuses)],
  '/customers': [{
    in: 'query',
    name: 'full_name',
    description: 'Поиск по части ФИО без учёта регистра',
    schema: { type: 'string', example: 'Иванов' },
  }],
};
const invalid = result('Некорректный запрос', ref('Error'));
const html = { 'text/html': { schema: { type: 'string' } } };
const invalidBody = {
  description: 'Ошибка валидации или синтаксиса JSON',
  content: { ...invalid.content, ...html },
};
const missing = result('Запись не найдена', ref('Error'));
const conflict = result('Запись уже существует, используется или операция недоступна в текущем статусе', ref('Error'));
const internal = { description: 'Внутренняя ошибка сервера', content: html };

function operation(tag, summary, responses, extra = {}) {
  return { tags: [tag], summary, ...extra, responses: { ...responses, 500: internal } };
}

export function swaggerDocument() {
  const paths = {};
  const schemas = {
    Error: {
      type: 'object',
      required: ['error'],
      properties: {
        error: { type: 'string' },
        details: {
          type: 'array',
          items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } },
        },
      },
    },
    RentalInput: {
      ...rentalInput,
      properties: {
        ...rentalInput.properties,
        ends_at: { ...rentalInput.properties.ends_at, example: new Date(Date.now() + 5_400_000).toISOString() },
      },
    },
    Rental: rental,
    RentalCreated: rentalCreated,
  };

  for (const { path, tag, model, input, output } of resources) {
    schemas[model] = output;
    schemas[`${model}Input`] = input;
    const parameters = listParameters[path];
    const writeConflict = path === '/customers' ? {} : { 409: conflict };
    paths[`/api${path}`] = {
      get: operation(tag, 'Получить список', {
        200: result('Список записей', array(model)), ...(parameters && { 400: invalid }),
      }, parameters ? { parameters } : {}),
      post: operation(tag, 'Создать запись', { 201: result('Запись создана', ref(model)), 400: invalidBody, ...writeConflict }, {
        requestBody: body(`${model}Input`),
      }),
    };
    paths[`/api${path}/{id}`] = {
      parameters: [pathId],
      get: operation(tag, 'Получить запись', { 200: result('Запись', ref(model)), 400: invalid, 404: missing }),
      put: operation(tag, 'Изменить запись', {
        200: result('Запись изменена', ref(model)), 400: invalidBody, 404: missing, ...writeConflict,
      }, { requestBody: body(`${model}Input`) }),
      delete: operation(tag, 'Удалить запись', {
        204: { description: 'Запись удалена' }, 400: invalid, 404: missing, 409: conflict,
      }),
    };
  }

  const tag = 'Аренда';
  paths['/api/rentals'] = {
    get: operation(tag, 'Получить список аренд', { 200: result('Список аренд', array('Rental')), 400: invalid }, {
      parameters: [queryId('locker_id'), queryId('customer_id'), queryStatus(rentalStatuses)],
    }),
    post: operation(tag, 'Оформить аренду', {
      201: result('Аренда оформлена, ячейка занята', ref('RentalCreated')), 400: invalidBody, 404: missing, 409: conflict,
    }, {
      requestBody: body('RentalInput'),
      description: 'Начало устанавливает сервер. Стоимость равна тарифу за час, умноженному на количество начатых часов. Код доступа возвращается при оформлении.',
    }),
  };
  paths['/api/rentals/{id}'] = {
    parameters: [pathId],
    get: operation(tag, 'Получить аренду', { 200: result('Аренда', ref('Rental')), 400: invalid, 404: missing }),
  };

  for (const [action, summary] of [['complete', 'Завершить аренду'], ['cancel', 'Отменить аренду']]) {
    paths[`/api/rentals/{id}/${action}`] = {
      parameters: [pathId],
      post: operation(tag, summary, {
        200: result('Ячейка освобождена', ref('Rental')), 400: invalid, 404: missing, 409: conflict,
      }),
    };
  }

  return {
    openapi: '3.0.3',
    info: { title: 'Ячейки камер хранения', version: '1.0.0' },
    servers: [{ url: '/' }],
    tags: [...resources.map(({ tag: name }) => ({ name })), { name: tag }],
    paths,
    components: { schemas },
  };
}
