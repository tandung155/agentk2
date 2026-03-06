const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Source = sequelize.define('Source', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  url: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      isUrl: true
    }
  },
  selectors: {
    type: DataTypes.JSONB,
    allowNull: true,
    comment: 'CSS selectors để trích xuất nội dung'
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  lastScraped: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  timestamps: true
});

module.exports = Source; 