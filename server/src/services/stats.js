import { Agent, Carrier, Category, Policy, User } from '../models/index.js';

const countBy = (localField, from, nameField) => [
  { $group: { _id: `$${localField}`, count: { $sum: 1 } } },
  { $lookup: { from, localField: '_id', foreignField: '_id', as: 'doc' } },
  { $unwind: '$doc' },
  { $project: { _id: 0, name: `$doc.${nameField}`, count: 1 } },
  { $sort: { count: -1, name: 1 } },
];

export async function getStats() {
  const [policies, users, carriers, categories, agents, [groups]] = await Promise.all([
    Policy.countDocuments(),
    User.countDocuments(),
    Carrier.countDocuments(),
    Category.countDocuments(),
    Agent.countDocuments(),
    Policy.aggregate([{
      $facet: {
        byCategory: countBy('categoryId', 'policy_categories', 'categoryName'),
        byAgent: countBy('agentId', 'agents', 'name'),
        byMonth: [
          { $group: { _id: { $dateToString: { date: '$startDate', format: '%Y-%m' } }, count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, month: '$_id', count: 1 } },
        ],
      },
    }]),
  ]);
  return { totals: { policies, users, carriers, categories, agents }, ...groups };
}
