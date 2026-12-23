import { Policy, User } from '../models/index.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function searchPolicies(username, { page, limit, skip }) {
  const userIds = await User.find({ firstName: { $regex: escapeRegex(username), $options: 'i' } }).distinct('_id');
  const filter = { userId: { $in: userIds } };
  const [total, data] = await Promise.all([
    Policy.countDocuments(filter),
    Policy.find(filter)
      .sort({ startDate: -1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'firstName email phone dob state zip')
      .populate('categoryId', 'categoryName')
      .populate('companyId', 'companyName')
      .populate('agentId', 'name')
      .populate('accountId', 'name')
      .lean(),
  ]);
  return {
    page,
    limit,
    total,
    data: data.map(({ userId, categoryId, companyId, agentId, accountId, ...policy }) => ({
      ...policy, user: userId, category: categoryId, company: companyId, agent: agentId, account: accountId,
    })),
  };
}

const lookupOne = (from, localField, as) => [
  { $lookup: { from, localField, foreignField: '_id', as } },
  { $unwind: `$${as}` },
];

export async function aggregateByUser({ page, limit, skip }) {
  const [result] = await Policy.aggregate([
    { $group: { _id: '$userId', policyCount: { $sum: 1 } } },
    ...lookupOne('users', '_id', 'user'),
    { $sort: { policyCount: -1, 'user.firstName': 1, _id: 1 } },
    {
      $facet: {
        total: [{ $count: 'count' }],
        // Policies are only joined for the users on this page.
        data: [
          { $skip: skip },
          { $limit: limit },
          {
            $lookup: {
              from: 'policies',
              localField: '_id',
              foreignField: 'userId',
              as: 'policies',
              pipeline: [
                { $sort: { startDate: -1, _id: 1 } },
                ...lookupOne('policy_categories', 'categoryId', 'category'),
                ...lookupOne('policy_carriers', 'companyId', 'company'),
                {
                  $project: {
                    policyNumber: 1, startDate: 1, endDate: 1,
                    category: '$category.categoryName', company: '$company.companyName',
                  },
                },
              ],
            },
          },
          {
            $project: {
              _id: 0, userId: '$_id', firstName: '$user.firstName', email: '$user.email', policyCount: 1, policies: 1,
            },
          },
        ],
      },
    },
  ]);
  return { page, limit, total: result.total[0]?.count ?? 0, data: result.data };
}
