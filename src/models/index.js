const User = require('./User');
const Source = require('./Source');
const Topic = require('./Topic');
const Article = require('./Article');

// Thiết lập mối quan hệ giữa các model
// User - Article (người tạo bài viết)
User.hasMany(Article, { as: 'createdArticles', foreignKey: 'createdBy' });
Article.belongsTo(User, { as: 'creator', foreignKey: 'createdBy' });

// User - Article (người duyệt bài viết)
User.hasMany(Article, { as: 'reviewedArticles', foreignKey: 'approvedBy' });
Article.belongsTo(User, { as: 'approver', foreignKey: 'approvedBy' });

// Topic - Article (nhiều-nhiều)
Topic.belongsToMany(Article, { through: 'ArticleTopics' });
Article.belongsToMany(Topic, { through: 'ArticleTopics' });

// Source - Article (nhiều-nhiều)
Source.belongsToMany(Article, { through: 'ArticleSources' });
Article.belongsToMany(Source, { through: 'ArticleSources' });

module.exports = {
  User,
  Source,
  Topic,
  Article
}; 